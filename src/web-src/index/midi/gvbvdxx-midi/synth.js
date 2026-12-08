var dialog = require("../../../dialog.js");
var AudioLib = require("./audio.js");
var JSZip = require("jszip");
var {MIDI_COMMAND} = require("./def.js");
var GvbvdxxMidiFX = require("./fx.js");
var {initGSF} = require("./gsf.js");

class GvbvdxxMidiSynth {
    constructor () {
        this.listeners = { soundfontLoaded: [] };
        this.isLoaded = false;
        this.sf = null;
        this._globalVolume = 1;
        this.fx = new GvbvdxxMidiFX(this);
        initGSF(this);
    }

    //Volume control:

    set globalVolume (value) {
        if (this._globalVolume == value) {
            return;
        }
        var v = value;
        if (v < 0) {
            v = 0;
        }
        if (v > 1) {
            v = 1;
        }
        this._globalVolume = v;
        this.fx.activeChannels.forEach((channel) => channel.calculateVolume());
    }

    get globalVolume() {
        return this._globalVolume;
    }

    //Listener handling:

    addEventListener (name,func,options = {}) {
        var functions = this.listeners[name];
        if (!functions) {
            return;
        }
        var _func = func;

        if (options.once) {
            _func = (...a) => {
                this.removeEventListener(name,_func);
                return func(...a);
            };
        }

		functions.push(_func);
	}

    removeEventListener(name, func) {
        var functions = this.listeners[name];
        if (!functions) {
            return;
        }
        this.listeners[name] = functions.filter((f) => f !== func);
    }

    //Note control functions

    noteOn(channel, midiNote, volume) {
        if (!this.isLoaded) {
            return;
        }
        if (
            !Number.isInteger(channel) ||
            channel < 0 ||
            channel >= this.fx.activeChannels.length ||
            !Number.isInteger(midiNote) ||
            midiNote < 0 ||
            midiNote > 127 ||
            !Number.isFinite(volume)
        ) {
            return;
        }
        var cappedVolume = volume / 127;
        if (cappedVolume < 0) cappedVolume = 0;
        if (cappedVolume > 1) cappedVolume = 1;
        
        this.fx.startNote(channel, midiNote, cappedVolume);
    }

    noteOff(channel, midiNote) {
        if (
            !Number.isInteger(channel) ||
            channel < 0 ||
            channel >= this.fx.activeChannels.length ||
            !Number.isInteger(midiNote) ||
            midiNote < 0 ||
            midiNote > 127
        ) {
            return;
        }
        this.fx.stopNote(channel, midiNote);
    }

    setProgram(channel, instrument) {
        if (!Number.isInteger(instrument) || instrument < 0 || instrument > 127) {
            return;
        }
        if (!Number.isInteger(channel) || channel < 0 || channel >= this.fx.activeChannels.length) {
            return;
        }
        this.fx.programChange(channel, instrument);
    }

    //Midi input handling:

    sendMidi(message) {

        var status = message[0];
        var command = status & 0xF0; 
        var channel = status & 0x0F; 
        var data1 = message[1];      
        var data2 = message[2];      

        switch (command) {
            case MIDI_COMMAND.NOTE_OFF:
                this.noteOff(channel, data1);
                break;

            case MIDI_COMMAND.NOTE_ON:
                if (data2 > 0) {
                    this.noteOn(channel, data1, data2);
                } else {
                    this.noteOff(channel, data1);
                }
                break;

            case MIDI_COMMAND.CONTROL_CHANGE:
                this.fx.controlChange(channel, data1, data2);
                break;

            case MIDI_COMMAND.PROGRAM_CHANGE:
                this.setProgram(channel, data1);
                break;
            
            case MIDI_COMMAND.PITCH_BEND:
                this.fx.pitchBend(channel, data1, data2);
                break;
        }
    }
}

module.exports = GvbvdxxMidiSynth;