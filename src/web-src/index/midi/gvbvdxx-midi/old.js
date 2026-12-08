var dialog = require("../../../dialog.js");
var AudioLib = require("./audio.js");
var JSZip = require("jszip");

class GvbvdxxMidiSynthSample {

}

class GvbvdxxMidiSynthChannel {
    constructor (synth) {
        this.synth = synth;
        this.instrument = 0;
        this.volume = 1;
        this.pan = 0;
        this.pitchBend = 0;      // Semitone offset (-2 to +2 by default)
        this.bendRange = 2;      // Default 2 semitones
        this.rpnMSB = 127;       // Track active RPN high byte
        this.rpnLSB = 127;       // Track active RPN low byte
        this._activeNotes = new Map();
        this._activeNotesArray = [];
    }

    _addActiveNoteArray(obj) {
        this._activeNotesArray.push(obj);
    }
    _removeActiveNoteArray(obj) {
        this._activeNotesArray = this._activeNotesArray.filter((o) => o !== obj);
    }

    calculateVolume (noteVolume) {
        var channelVol = this.volume * noteVolume;
        return channelVol * this.synth.globalVolume;
    }

    updateVolume() {
        var notesArray = this._activeNotesArray;
        for (var note of notesArray) {
            note.updateVolume();
        }
    }
    updatePitchBend() {
        for (var note of this._activeNotesArray) {
            note.updatePitchBend();
        }
    }

    updatePan(panValue) {

    }
    allNotesOff() {
        // Stop every active note on this channel
        for (var noteObj of this._activeNotesArray) {
            if (noteObj && typeof noteObj.stop === 'function') {
                noteObj.stop();
            }
        }
        this._activeNotes.clear();
        this._activeNotesArray = [];
    }
}

var AUDIO_FORMATS = [
    "wav",
    "mp3",
    "ogg"
];

function isAudioFormat(file) {
    var extension = file.split(".").pop();
    if (!extension) {
        return false;
    }
    extension = extension.trim().toLowerCase();
    return AUDIO_FORMATS.indexOf(extension) > -1;
}

class GvbvdxxMidiSynth {
    constructor (soundfontContent) {
        this.listeners = { soundfontLoaded: [] };
        this.isLoaded = false;
        this.sf = null;
        this.globalVolume = 0.6;
        this.initFX();
        this.loadGSF(soundfontContent);
    }

    initFX() {
        this.fx = {};
        this.fx.tickAsync = function () { return new Promise((a) => { setTimeout(a, 1); }); };
        this.tickAsync = function () { return new Promise((a) => { setTimeout(a, 1); }); };
        this.fx.waitAsync = function (secs) { return new Promise((a) => { setTimeout(a, secs * 1000); }); };
        this.fx.fadeOut = async function (audio, noteEffect, fx, fxNoteObj) {
            if (fx && fx.releaseSpeed) {
                var initialVolume = noteEffect.volume;
                var vol = initialVolume * 100;
                while (Math.round(vol * 50) > 0.08) {
                    await this.tickAsync();
                    vol += (0 - vol) / (fx.releaseSpeed * 40);
                    noteEffect.volume = vol / 100;
                    fxNoteObj.updateVolume();
                }
            }
            if (audio) {
                noteEffect.volume = 0;
                fxNoteObj.updateVolume();
                audio.pause();
                if (typeof audio.remove === 'function') {
                    audio.remove();
                }
            }
        };
        this.detune = 0;

        var obj = this;

        this.fx.activeChannels = [];
        var channelsCount = 16; // Standard 16 MIDI channels (0-15)
        var i = 0;
        while (i < channelsCount) {
            var emptyChannel = new GvbvdxxMidiSynthChannel(this);
            this.fx.activeChannels[i] = emptyChannel;
            i += 1;
        }

        this.fx.preload = {};
        
        // Fixed parameters to avoid shadowing and null-reference errors
        this.fx.startNote = async function (channelIndex, note, vel) {
            this.stopNote(channelIndex, note);
            
            // Guard against uninitialized soundfont data
            if (!obj.isLoaded || !obj.sf || !obj.sf.preload || !obj.sf.json) {
                return;
            }
            
            var channelObj = this.activeChannels[channelIndex];
            if (!channelObj) {
                return;
            }
            
            var instrumentNum = channelObj.instrument;
            var isDrums = (MIDI_DRUM_CHANNEL === channelIndex);
            var src = null;
            var fxData = null;

            if (isDrums) {
                if (obj.sf.json.drums && obj.sf.json.drums[note.toString()]) {
                    fxData = obj.sf.json.drums[note.toString()];
                    src = "drums/" + fxData.file;
                }
            } else {
                if (obj.sf.json.instruments && obj.sf.json.instruments[instrumentNum.toString()]) {
                    fxData = obj.sf.json.instruments[instrumentNum.toString()];
                    src = "instruments/" + fxData.file;
                }
            }

            if (!src || !fxData || !obj.sf.preload[src]) {
                return;
            }

            var noteEffect = {volume: vel};
            var audio = new AudioLib.Player(obj.sf.preload[src]);
            audio.setVolume(channelObj.calculateVolume(noteEffect.volume));
            var tuningNote = 60;
            var fixedNote = false;
            if (fxData.tuning) {
                if (fxData.tuning.note) {
                    tuningNote = fxData.tuning.note;
                }
                if (fxData.tuning.fixedNote) {
                    fixedNote = fxData.tuning.fixedNote;
                }
            }
            if (!fixedNote) {
                audio.preservesPitch = false;
                audio.playbackRate = (2 ** ((note - tuningNote) / 12)) - obj.detune;
            }
            var basePlaybackRate = 1;
            if (!fixedNote) {
                basePlaybackRate = (2 ** ((note - tuningNote) / 12)) - obj.detune;
                audio.playbackRate = basePlaybackRate;
            }
            audio.play();

            var _this = this;
            var fxNoteObj = {
                baseRate: basePlaybackRate,
                stop: async () => {
                    channelObj._removeActiveNoteArray(fxNoteObj);
                    channelObj._activeNotes.delete(note);
                    await _this.fadeOut(audio, noteEffect, fxData, fxNoteObj);
                },
                updatePitchBend: function () {
                    // Apply pitch bend multiplier on top of the base note rate
                    var bendMultiplier = 2 ** (channelObj.pitchBend / 12);
                    audio.playbackRate = this.baseRate * bendMultiplier;
                },
                updateVolume: async () => {
                    audio.setVolume(channelObj.calculateVolume(noteEffect.volume));
                },
            };
            channelObj._addActiveNoteArray(fxNoteObj);
            channelObj._activeNotes.set(note, fxNoteObj);
        };

        this.fx.stopNote = async function (channelIndex, note) {
            var channelObj = this.activeChannels[channelIndex];
            if (!channelObj) {
                return;
            }
            var activeNoteFX = channelObj._activeNotes.get(note);
            if (activeNoteFX) {
                activeNoteFX.stop();
            }
        };

        this.fx.programChange = async function (channelIndex, instrument) {
            var channelObj = this.activeChannels[channelIndex];
            if (!channelObj) {
                return;
            }
            channelObj.instrument = instrument;
        };
        this.fx.controlChange = function (channelIndex, controllerNumber, controllerValue) {
            var channelObj = this.activeChannels[channelIndex];
            if (!channelObj) {
                return;
            }

            if (controllerNumber === 7) {
                // Volume (CC 7)
                var volume = controllerValue / 127;
                channelObj.volume = volume;
                channelObj.updateVolume();
            } 
            else if (controllerNumber === 10) {
                // Panning (CC 10)
                var pan = (controllerValue - 64) / 64; 
                channelObj.pan = pan;
                channelObj.updatePan();
            }
            else if (controllerNumber === 120 || controllerNumber === 123) {
                // All Sound Off (120) or All Notes Off (123)
                channelObj.allNotesOff();
            }
            else if (controllerNumber === 101) {
                channelObj.rpnMSB = controllerValue;
            }
            else if (controllerNumber === 100) {
                channelObj.rpnLSB = controllerValue;
            }
            else if (controllerNumber === 6) {
                // Data Entry MSB: if RPN is set to Pitch Bend Range (MSB=0, LSB=0)
                if (channelObj.rpnMSB === 0 && channelObj.rpnLSB === 0) {
                    channelObj.bendRange = controllerValue; // e.g., 2 or 12 semitones
                }
            }
            else if (controllerNumber === 121) {
                channelObj.volume = 1;
                channelObj.pan = 0;
                channelObj.bendRange = 2;
                channelObj.rpnMSB = 127;
                channelObj.rpnLSB = 127;
                channelObj.updateVolume();
            }
        };
        this.fx.pitchBend = function (channelIndex, data1, data2) {
            var channelObj = this.activeChannels[channelIndex];
            if (!channelObj) {
                return;
            }
            
            // Combine LSB (data1) and MSB (data2) into a 14-bit integer (0 to 16383)
            var bendValue = (data2 << 7) | data1;
            
            // Normalize around center (8192) -> range becomes -8192 to +8192
            var normalized = bendValue - 8192;
            
            // Convert to semitones based on the bend range (default 2 semitones)
            var semitones = (normalized / 8192) * channelObj.bendRange;
            
            channelObj.pitchBend = semitones;
            channelObj.updatePitchBend();
        };
    }

    async loadGSF(zipSource) {
        try {
            var zipContent = null;
            if (typeof zipSource == "string") {
                var req = await fetch(zipSource);
                zipContent = await req.arrayBuffer();
            } else if (zipSource instanceof ArrayBuffer) {
                zipContent = zipSource;
            }
            
            if (!zipContent) {
                throw new Error("Unrecognized type passed to loadGSF");
            }

            var zip = await JSZip.loadAsync(zipContent);
            var jsonFile = zip.files["soundfont.json"];
            if (!jsonFile) {
                throw new Error("soundfont.json missing from soundfont container.");
            }
            
            var jsonText = await jsonFile.async("text");
            var sfJson = JSON.parse(jsonText);
            var preload = {};

            var decodeAll = Object.keys(zip.files).map(async (file) => {
                if (isAudioFormat(file)) {
                    var zipFile = zip.files[file];
                    var fileBuffer = await zipFile.async("arrayBuffer");
                    var decoded = await AudioLib.decodeAsync(fileBuffer);
                    preload[file] = decoded;
                }
            });

            await Promise.all(decodeAll);

            this.sf = {
                zip: zip,
                json: sfJson,
                preload: preload
            };
            this.isLoaded = true;

            this.listeners.soundfontLoaded.forEach((callback) => { callback(); });
        } catch (e) {
            console.error("GSF Load Error:", e);
            if (typeof document !== 'undefined' && document.body) {
                document.body.innerHTML = e.message || e;
            }
        }
    }

    noteOn(channel, midiNote, volume) {
        if (!this.isLoaded || channel < 0 || channel >= this.fx.activeChannels.length) {
            return;
        }
        var cappedVolume = volume / 127;
        if (cappedVolume < 0) cappedVolume = 0;
        if (cappedVolume > 1) cappedVolume = 1;
        
        this.fx.startNote(channel, midiNote, cappedVolume);
    }

    noteOff(channel, midiNote) {
        if (!this.isLoaded || channel < 0 || channel >= this.fx.activeChannels.length) {
            return;
        }
        this.fx.stopNote(channel, midiNote);
    }

    setProgram(channel, instrument) {
        if (!this.isLoaded || instrument < 0 || instrument > 127) {
            return;
        }
        if (channel < 0 || channel >= this.fx.activeChannels.length) {
            return;
        }
        this.fx.programChange(channel, instrument);
    }

    sendMidi(message) {
        if (!this.isLoaded) return;
        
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