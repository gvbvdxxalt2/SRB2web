
var AudioLib = require("./audio.js");
var {GSF_LOOP_MODES, GSF_LOOP_FORMATS, GSF_FIXED_NOTE_VALUE} = require("./def.js");

class GMidiSampleProperties {
    constructor (gsf, instrument, data) {
        this.gsf = gsf;
        this.instrument = instrument;
        this.data = null;
        this.parseData(data);
    }

    parseData (data) {
        if (typeof data.baseNote !== "number") {
            throw new Error("Base note is required for sample property.");
        }
        if (data.baseNote !== GSF_FIXED_NOTE_VALUE && (data.baseNote < 0 || data.baseNote > 127)) {
            throw new Error("Base note must be between 0 to 127, or "+GSF_FIXED_NOTE_VALUE+" if a fixed note.");
        }
        if (!data.data) {
            throw new Error("Audio data is required for sample property.");
        }
        if (typeof data.releaseSpeed !== "number") {
            data.releaseSpeed = 0;
        }
        this.data = data.data;
        this.baseNote = data.baseNote;
        this.tuningCents = typeof data.tuningCents === "number"
            ? data.tuningCents
            : 0;
        this.scaleTuning = typeof data.scaleTuning === "number"
            ? data.scaleTuning
            : 100;
        this.gain = typeof data.gain === "number" ? data.gain : 1;
        this.releaseSpeed = data.releaseSpeed;
        this.delay = typeof data.delay === "number" ? data.delay : 0.001;
        this.attack = typeof data.attack === "number" ? data.attack : 0.001;
        this.hold = typeof data.hold === "number" ? data.hold : 0;
        this.decay = typeof data.decay === "number" ? data.decay : 0;
        this.sustainLevel = typeof data.sustainLevel === "number" ? data.sustainLevel : 1.0;

        if (data.loop) {
            this.calculateLoop(data.loop);
        } else {
            this.calculateLoop({
                mode: GSF_LOOP_MODES.NO_LOOP
            });
        }
    }

    calculateLoop (loopData) {
        var mode = loopData.mode;
        var format = loopData.format;
        var start = loopData.start;
        var end = loopData.end;

        switch (mode) {
            case (GSF_LOOP_MODES.LOOP_INFINITE_FINISH):
                this.loopMode = GSF_LOOP_MODES.LOOP_INFINITE_FINISH;
                break;
            case (GSF_LOOP_MODES.LOOP_INFINITE):
                this.loopMode = GSF_LOOP_MODES.LOOP_INFINITE;
                break;
            case (GSF_LOOP_MODES.NO_LOOP):
                this.loopMode = GSF_LOOP_MODES.NO_LOOP;
                this.loopStart = 0;
                this.loopEnd = 0;
                return;
            default:
                throw new Error("Unrecognized loop mode: "+mode);
                break;
        }

        if (typeof start !== "number") {
            throw new Error("Loop start must be number");
        }
        if (typeof end !== "number") {
            //Actually allow it to not be assigned so that if
            // the loop is at the end of the sample we can reduce JSON data size.
            end = AudioLib.getDuration(this.data);
        }

        //Calculate time in seconds.
        var startSec = 0;
        var endSec = 0;
        var sampleRate = AudioLib.getDataSampleRate(this.data);

        switch (format) {
            case (GSF_LOOP_FORMATS.SECONDS):
                startSec = start;
                endSec = end;
                break;
            case (GSF_LOOP_FORMATS.MS):
                startSec = start / 1000;
                endSec = end / 1000;
                break;
            case (GSF_LOOP_FORMATS.SAMPLE):
                startSec = start / sampleRate;
                endSec = end / sampleRate;
                break;
            default:
                throw new Error("Unrecognized loop format: "+format);
                break;
        }

        this.loopStart = startSec;
        this.loopEnd = endSec;
    }
}

class GMidiInstrumentProperties {
    constructor (gsf, isDrumkit, instrumentData) {

        this.gsf = gsf;
        this.isDrumkit = !!isDrumkit;

        this.clearProperties();
        this.parseInstrumentData(instrumentData);
        this.initInstrumentNotes();
    }

    clearProperties() {
        this.noteSamples = {};
    }

    _findSampleFromNote(noteNumber) {
        var found = -1;
        var i = 127;
        while (i >= 0) {
            if (this.noteSamples[i] && noteNumber >= i) {
                found = i;
                break;
            }
            i -= 1;
        }
        if (found > -1) {
            return this.noteSamples[found];
        }
        var i = 0;
        while (i <= 127) {
            if (this.noteSamples[i]) {
                return this.noteSamples[i];
            }
            i += 1;
        }
        return null;
    }

    initInstrumentNotes () {
        var noteNum = 0;
        var noteSampleArray = [];
        while (noteNum <= 127) {
            var sample = this._findSampleFromNote(noteNum);
            noteSampleArray.push(sample);
            noteNum += 1;
        }
        this.noteSampleArray = noteSampleArray;
    }

    locateSample(samplePath) {
        return this.gsf.locateSample(samplePath);
    }

    _locateLegacySample(file) {
        var sample = this.locateSample(file);
        if (!sample) {
            var directory = this.isDrumkit ? "drums" : "instruments";
            sample = this.locateSample(directory + "/" + file);
        }
        if (!sample) {
            throw new Error("Sample not found in soundfont: " + file);
        }
        return sample;
    }

    _legacyDataParseSample(data) {
        var sample = this._locateLegacySample(data.file);
        if (!data.tuning) {
            throw new Error("Legacy data instrument missing tuning properties.");
        }
        var sampleInfo = {
            data: sample,
            baseNote: data.tuning.fixedNote ? GSF_FIXED_NOTE_VALUE : data.tuning.note,
            releaseSpeed: data.releaseSpeed,
            loop: null,
        };
        var sampleProperties = new GMidiSampleProperties(this.gsf, this, sampleInfo);
        this.noteSamples[sampleInfo.baseNote] = sampleProperties;
    }

    _legacyDataParseKit(drumkitNotes) {
        for (var drumkitNote of Object.keys(drumkitNotes)) {
            var data = drumkitNotes[drumkitNote];
            var sample = this._locateLegacySample(data.file);
            var sampleInfo = {
                data: sample,
                baseNote: data.tuning.fixedNote ? GSF_FIXED_NOTE_VALUE : data.tuning.note,
                releaseSpeed: data.releaseSpeed,
                loop: null,
            };
            var sampleProperties = new GMidiSampleProperties(this.gsf, this, sampleInfo);
            this.noteSamples[+drumkitNote] = sampleProperties;
        }
    }

    _legacyDataParse(data) {
        if (this.isDrumkit) {
            return this._legacyDataParseKit(data);
        } else {
            return this._legacyDataParseSample(data);
        }
    }

    _isLegacyData(data) {
        return !data.samplesForNotes &&
            (this.isDrumkit || typeof data.file == "string");
    }

    parseInstrumentData (data) {
        this.clearProperties();
        if (this._isLegacyData(data)) {
            this._legacyDataParse(data);
            this.initInstrumentNotes();
            return;
        }

        if (!data.samplesForNotes) {
            throw new Error("samplesForNotes is missing or undefined.");
        }

        for (var noteNumber of Object.keys(data.samplesForNotes)) {
            var sampleInfo = data.samplesForNotes[noteNumber];
            var sampleInfos = Array.isArray(sampleInfo) ? sampleInfo : [sampleInfo];
            if (sampleInfos.length === 0) {
                throw new Error("No audio samples are defined for note " + noteNumber + ".");
            }
            var sampleProperties = sampleInfos.map((sampleInfo) => {
                if (!sampleInfo || !sampleInfo.data) {
                    throw new Error("Audio data is missing for note " + noteNumber + ".");
                }
                return new GMidiSampleProperties(this.gsf, this, sampleInfo);
            });
            this.noteSamples[+noteNumber] = sampleProperties.length === 1
                ? sampleProperties[0]
                : sampleProperties;
        }
    }
}

module.exports = GMidiInstrumentProperties;