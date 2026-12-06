mergeInto(LibraryManager.library, {
  WebMidi_SetSoundfontPath: function (soundfont_path) {
    if (Module.MidiOn_SetSoundfontPath) {
      Module.MidiOn_SetSoundfontPath(UTF8ToString(soundfont_path));
    }
  },
  WebMidi_SetMidiPlayer: function (midiPlayer) {
    if (Module.MidiOn_SetMidiPlayer) {
      Module.MidiOn_SetMidiPlayer(midiPlayer);
    }
  },
  WebMidi_LoadMidi: function (data, size, loopPoint) {
    if (Module.MidiOn_LoadMidi) {
      Module.MidiOn_LoadMidi(data, size, loopPoint);
    }
  },
  WebMidi_Play: function (isLooped, loopPoint) {
    if (Module.MidiOn_Play) {
      Module.MidiOn_Play(isLooped, loopPoint);
    }
  },
  WebMidi_Pause: function () {
    if (Module.MidiOn_Pause) {
      Module.MidiOn_Pause();
    }
  },
  WebMidi_Resume: function () {
    if (Module.MidiOn_Resume) {
      Module.MidiOn_Resume();
    }
  },
  WebMidi_SetVolume: function (volume) {
    if (Module.MidiOn_SetVolume) {
      Module.MidiOn_SetVolume(volume);
    }
  },
  WebMidi_Halt: function () {
    if (Module.MidiOn_Halt) {
      Module.MidiOn_Halt();
    }
  },
  WebMidi_GetPlaybackProgress: function () {
    if (Module.MidiOn_HandleGetProgress) {
      return +Module.MidiOn_HandleGetProgress() || 0;
    }
    return 0;
  }
});
