var {GSF_LOOP_FORMATS, GSF_LOOP_MODES, GSF_FIXED_NOTE_VALUE, MIDI_DRUM_CHANNEL, GSF_DRUMKIT_NAME} = require("./def.js");

class GvbvdxxMidiSynthChannel {
    constructor (synth, number) {
        this.synth = synth;
        this.instrument = 0;
        this.isDrumkit = number == MIDI_DRUM_CHANNEL;
        this.volume = 1;
        this.pan = 0;
        this.pitchBend = 0;      // Semitone offset (-2 to +2 by default)
        this.bendRange = 2;      // Default 2 semitones
        this.rpnMSB = 127;       // Track active RPN high byte
        this.rpnLSB = 127;       // Track active RPN low byte
        this._activeNotes = new Map();
        this._activeNotesArray = [];
        this._sustainedNotes = new Set();
        this.sustainPedal = false;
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

    setSustainPedal(isDown) {
        if (this.sustainPedal === isDown) {
            return;
        }
        this.sustainPedal = isDown;
        if (!isDown) {
            var notes = Array.from(this._sustainedNotes);
            this._sustainedNotes.clear();
            for (var note of notes) {
                note.stop();
            }
        }
    }

    allNotesOff(immediate = false) {
        var notes = new Set([
            ...this._activeNotesArray,
            ...this._sustainedNotes,
        ]);
        for (var noteObj of notes) {
            if (immediate) {
                noteObj.stop(true);
            } else if (this.sustainPedal && !this.isDrumkit) {
                this._sustainedNotes.add(noteObj);
                if (this._activeNotes.get(noteObj.note) === noteObj) {
                    this._activeNotes.delete(noteObj.note);
                }
            } else {
                noteObj.stop();
            }
        }
        this._activeNotes.clear();
        this._activeNotesArray = immediate
            ? []
            : this._activeNotesArray.filter(
                (note) =>
                    note.channel.isDrumkit ||
                    this._sustainedNotes.has(note),
            );
        if (immediate) {
            this._sustainedNotes.clear();
        }
    }
}

module.exports = GvbvdxxMidiSynthChannel;