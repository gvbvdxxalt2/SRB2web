var MIDI_COMMAND = {
    NOTE_OFF: 0x80,
    NOTE_ON: 0x90,
    CONTROL_CHANGE: 0xB0,
    PROGRAM_CHANGE: 0xC0,
    PITCH_BEND: 0xE0,
    SYSEX: 0xF0,
};

function handleOPL3Message(adlSynth, message) {
    if (!message || message.length === 0) {
        return;
    }

    var status = message[0];

    // Handle System Exclusive (SysEx) messages starting with 0xF0
    if (status === MIDI_COMMAND.SYSEX) {
        if (typeof adlSynth.systemExclusive === 'function') {
            adlSynth.systemExclusive(message);
        }
        return;
    }

    var command = status & 0xF0; // Upper 4 bits: command type
    var channel = status & 0x0F; // Lower 4 bits: MIDI channel (0-15)
    var data1 = message[1] || 0;      // Note number or controller number
    var data2 = message[2] || 0;      // Velocity or controller value

    switch (command) {
        case MIDI_COMMAND.NOTE_OFF: // Note Off
            adlSynth.noteOff(channel, data1);
            break;

        case MIDI_COMMAND.NOTE_ON: // Note On (velocity 0 is treated as Note Off)
            if (data2 > 0) {
                adlSynth.noteOn(channel, data1, data2);
            } else {
                adlSynth.noteOff(channel, data1);
            }
            break;

        case MIDI_COMMAND.CONTROL_CHANGE: // Control Change (Volume, Pan, Sustain, etc.)
            // Updated to match AdlMidi's controlChange method name
            adlSynth.controlChange(channel, data1, data2);
            break;

        case MIDI_COMMAND.PROGRAM_CHANGE: // Program / Instrument Change
            // Updated to match AdlMidi's programChange method name
            adlSynth.programChange(channel, data1);
            break;

        case MIDI_COMMAND.PITCH_BEND: // Pitch Bend
            // Combine data1 (LSB) and data2 (MSB) into a 14-bit bend value (0 - 16383)
            var bendValue = (data2 << 7) | data1; 
            adlSynth.pitchBend(channel, bendValue);
            break;
    }
}

module.exports = {
    handleOPL3Message
};