var dialog = require("../../../dialog.js");
var AudioLib = require("./audio.js");
var JSZip = require("jszip");
var {AUDIO_FORMATS, GSF_DRUMKIT_NAME} = require("./def.js");
var GMidiInstrumentProperties = require("./instrument.js");

function isAudioFormat(file) {
    var extension = file.split(".").pop();
    if (!extension) {
        return false;
    }
    extension = extension.trim().toLowerCase();
    return AUDIO_FORMATS.indexOf(extension) > -1;
}

function initGSF(synth) {
    synth.loadGSF = async function (zipSource) {
        this.gsf = null;
        this.isLoaded = false;
        var zipContent = null;
        if (typeof zipSource == "string") {
            var req = await fetch(zipSource);
            zipContent = await req.arrayBuffer();
        } else if (zipSource instanceof ArrayBuffer) {
            zipContent = zipSource;
        } else if (zipSource instanceof Uint8Array) {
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
        var gsfData = JSON.parse(jsonText);
        var preload = {};
        
        var decodeAll = Object.keys(zip.files).map(async (file) => {
            if (isAudioFormat(file)) {
                var zipFile = zip.files[file];
                var fileBuffer = await zipFile.async("arrayBuffer");
                var decoded = await AudioLib.decodeAsync(fileBuffer);
                var preloadPath = file.split("/").filter((p) => !!p).join("/");
                preload[preloadPath] = decoded;
            }
        });

        function locateSample(samplePath) {
            var preloadPath = samplePath.split("/").filter((p) => !!p).join("/");
            if (preload[preloadPath]) {
                return preload[preloadPath];
            }
            return null;
        }
        
        await Promise.all(decodeAll);

        var instruments = {};
        this.gsf = {
            zip,
            instruments,
            locateSample,
        };
        var parseInstrument = (instrumentData, isDrumkit) => {
            if (!instrumentData.samplesForNotes) {
                return new GMidiInstrumentProperties(this.gsf, isDrumkit, instrumentData);
            }

            var samplesForNotes = {};
            for (var noteNumber of Object.keys(instrumentData.samplesForNotes)) {
                var sampleInfo = instrumentData.samplesForNotes[noteNumber];
                var sampleInfos = Array.isArray(sampleInfo) ? sampleInfo : [sampleInfo];
                samplesForNotes[noteNumber] = sampleInfos.map((sampleInfo) => {
                    if (!sampleInfo || typeof sampleInfo.file !== "string") {
                        throw new Error("Sample file is missing for note " + noteNumber + ".");
                    }
                    var sampleData = sampleInfo.data || locateSample(sampleInfo.file);
                    if (!sampleData) {
                        throw new Error(
                            "Sample not found in soundfont: " + sampleInfo.file
                        );
                    }
                    return {
                        ...sampleInfo,
                        data: sampleData,
                    };
                });
                if (!Array.isArray(sampleInfo)) {
                    samplesForNotes[noteNumber] = samplesForNotes[noteNumber][0];
                };
            }

            return new GMidiInstrumentProperties(this.gsf, isDrumkit, {
                ...instrumentData,
                samplesForNotes,
            });
        };
        if (gsfData.drums) {
            instruments[GSF_DRUMKIT_NAME] = parseInstrument(gsfData.drums, true);
        }
        for (var instrumentID of Object.keys(gsfData.instruments)) {
            instruments[instrumentID] = parseInstrument(
                gsfData.instruments[instrumentID],
                false
            );
        }
        
        this.isLoaded = true;
        
        this.listeners.soundfontLoaded.forEach((callback) => { callback(); });
    };
}

module.exports = {initGSF};