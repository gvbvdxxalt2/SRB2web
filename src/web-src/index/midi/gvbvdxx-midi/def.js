var MIDI_DRUM_CHANNEL = 9;
var MIDI_COMMAND = {
    NOTE_OFF: 0x80,
    NOTE_ON: 0x90,
    CONTROL_CHANGE: 0xB0,
    PROGRAM_CHANGE: 0xC0,
    PITCH_BEND: 0xE0,
};
var AUDIO_FORMATS = [
    "wav",
    "mp3",
    "ogg"
];

var GSF_LOOP_MODES = {
    LOOP_INFINITE: "inf",
    LOOP_INFINITE_FINISH: "inf-end",
    NO_LOOP: "none",
};

var GSF_LOOP_FORMATS = {
    SAMPLE: "sample",
    SECONDS: "sec",
    MS: "ms",
};

var GSF_FIXED_NOTE_VALUE = -1;

var GSF_DRUMKIT_NAME = "DRUMKIT";

module.exports = {
    MIDI_DRUM_CHANNEL,
    MIDI_COMMAND,
    AUDIO_FORMATS,
    GSF_LOOP_MODES,
    GSF_LOOP_FORMATS,
    GSF_FIXED_NOTE_VALUE,
    GSF_DRUMKIT_NAME
};