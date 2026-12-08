
var dialog = require("../../dialog.js");

var SpessaSynth = null;
var { getSpessasynth, loadSpessasynth } = require("./lazy-spessasynth.js");

var TinySynth = null;
var { getTinysynth, loadTinysynth } = require("./lazy-tinysynth.js");

const AUDIO_WORKLET_NAME = "spessasynth-processor";
var { getWorkletData, loadWorklet } = require("./lazy-worklet.js");

var GvbvdxxMidiSynth = null;
var { getGMidi, loadGMidi } = require("./lazy-gvbvdxxmidi.js");

var OPL3 = null;
var { getOPL3, loadOPL3 } = require("./lazy-opl3.js");
var {handleOPL3Message} = require("./opl3-handler.js");

const MIDI_PLAYER = {
    SYNTH: 1,
    NATIVE: 2,
    TINYSYNTH: 3,
    GMIDI: 4,
    OPL3: 5,
    
    NONE: 0,
};

const MIDI_ACCESS_OPTIONS = {
    //sysex: true,
};

const SF2_DIRECTORIES = [
    //List of directories to check when finding SF2 files.
    //Ones highest take priority.
    "/addons/userdata/sf2/",
    "/addons/userdata/",
    "/home/web_user/",
    "/sf2/",
    "/"
];
const GSYNTH_PATH = "/gsf/gm.gsf";

const BUFFER_SIZE = 400;

class SRB2WebMidi {

    static async startSRB2WebMidi (moduleobj) {
        await loadSpessasynth();
        SpessaSynth = getSpessasynth();
        if (!SpessaSynth) {
            return null;
        }

        var { SpessaLog } = SpessaSynth;
        SpessaLog.setLogLevel(false, true, false);

        await loadTinysynth();
        TinySynth = getTinysynth();

        await loadGMidi();
        GvbvdxxMidiSynth = getGMidi();

        await loadOPL3();
        OPL3 = getOPL3();

        var webmidi = new SRB2WebMidi(moduleobj);
        return webmidi;
    }

    constructor (moduleobj) {
        this.module = moduleobj;
        this.synth = null;
        this.seq = null;
        this.audioContext = null;
        this.loadingSoundfont = false;
        this.soundfontPath = null;
        this.loopPoint = -1;
        this.looped = false;
        this.sentLoopCallback = false;
        this.gainEffect = 1;
        this.activePlayer = null;
        this.didLoop = false;
        this.midiAccess = null;
        this.midiOutputs = null;
        this.externalMidiInitialized = false;
        this.opl3 = null;
        this.initModule();
        this.initContext();
        this.initSynth();
    }

    initModule() {
        var mod = this.module;

        mod.MidiOn_SetSoundfontPath = this.SetSoundfontPath.bind(this);
        mod.MidiOn_SetMidiPlayer = this.SetMidiPlayer.bind(this);
        mod.MidiOn_LoadMidi = this.LoadMidi.bind(this);
        mod.MidiOn_Play = this.Play.bind(this);
        mod.MidiOn_Pause = this.Pause.bind(this);
        mod.MidiOn_Resume = this.Resume.bind(this);
        mod.MidiOn_SetVolume = this.SetVolume.bind(this);
        mod.MidiOn_HandleGetProgress = this.GetPlaybackProgress.bind(this);
        mod.MidiOn_Halt = this.Halt.bind(this);
    }

    initSynth() {
        if (this.synth) {
            return;
        }

        var { SpessaSynthProcessor, SpessaSynthSequencer } = SpessaSynth;

        var synth = new SpessaSynthProcessor(this.audioContext.sampleRate, {
            maxBufferSize: BUFFER_SIZE,
        });
        this.synth = synth;

        var seq = new SpessaSynthSequencer(synth);
        seq.onEventCall = this.handleSeqEvent.bind(this);
        seq.externalMIDIPlayback = true; //I'd rather send the controls directly through the events.
        this.seq = seq;

        var tinySynth = new TinySynth({
            quality: 1,
            internalContext: 0,
        });
        tinySynth.ready().then(() => {
            tinySynth.setAudioContext(this.audioContext);
        });
        this.tinySynth = tinySynth;

        this.gsynth = new GvbvdxxMidiSynth();
        this.gsynthLoaded = false;

        this.opl3 = new OPL3.AdlMidi();
        this.opl3.init();
    }

    async initContext() {
        if (this.audioContext) {
            try{
                this.audioContext.close();
            }catch(e){}
        }
        if (this.workletNode) {
            this.workletNode.port.onmessage = () => {};
        }

        var audioContext = new AudioContext();
        this.audioContext = audioContext;
        
        setTimeout(() => {
            if (audioContext.state !== "running") {
                this.initContext();
            }
        },1000);

        await loadWorklet();
        var AUDIO_WORKLET = getWorkletData();

        var workletBlob = new Blob([AUDIO_WORKLET], { type: 'application/javascript' });
        
        var workletUrl = URL.createObjectURL(workletBlob);
        await audioContext.audioWorklet.addModule(workletUrl);
        URL.revokeObjectURL(workletUrl);

        var workletNode = new AudioWorkletNode(audioContext, AUDIO_WORKLET_NAME);
        workletNode.connect(audioContext.destination);
        this.workletNode = workletNode;

        workletNode.port.onmessage = this.handleNodeMessage.bind(this);
    }

    handleNodeMessage(event) {
        if (!this.workletNode || !this.synth || !this.seq) {
            return;
        }

        var port = this.workletNode.port;
        var synth = this.synth;
        var seq = this.seq;
        var mod = this.module;

        seq.processTick();
        this.didLoop = false;
        var bufferSize = BUFFER_SIZE;
        var left = new Float32Array(bufferSize);
        var right = new Float32Array(bufferSize);
        synth.process(left,right);

        //Apply SRB2's requested gain volume effect.
        var i = 0;
        var gain = this.gainEffect;
        if (this.activePlayer !== MIDI_PLAYER.SYNTH) {
            gain = 0; //Entirely disable volume, so that native midi is seamless.
        }
        while (i < BUFFER_SIZE) {
            left[i] = left[i] * gain;
            right[i] = right[i] * gain;
            i += 1;
        }
        
        port.postMessage([left,right]);
        var loopNow = seq.currentTime >= seq.duration || seq.isFinished;
        if (!this.sentLoopCallback && loopNow) {
            this.sentLoopCallback = true;
            mod.ccall("WebMidi_MusicFinishedCallback", "void", [], []);
        }
        if (loopNow && this.looped) {
            seq.currentTime = this.loopPoint;
            seq.play();
            seq.isFinished = false;
        }

        if (!seq.externalMIDIPlayback) {
            seq.externalMIDIPlayback = true;
        }
    }

    searchForSoundfont(sourcePath) {
        var pathSplitter = "/";

        for (var searchPath of SF2_DIRECTORIES) {
            var sf2Path = searchPath.split(pathSplitter).concat(sourcePath.split(pathSplitter)).filter((p) => !!p).join(pathSplitter);
            if (!sf2Path.startsWith("/")) {
                sf2Path = "/" + sf2Path;
            }

            var exists = false;
            try{
                exists = !!FS.analyzePath(sf2Path).exists;
            }catch(e){}

            if (exists) {
                try{
                    return FS.readFile(sf2Path);
                }catch(e){}
            }
        }

        return null;
    }

    async handleSoundfontPath(newSoundfontPath) {
        this.stopMidiNotes();
        var { SoundBankLoader } = SpessaSynth;

        var targetSoundfontPath = newSoundfontPath;
        if (!newSoundfontPath.startsWith("/")) {
            targetSoundfontPath = "/"+targetSoundfontPath;
        }
        if (this.soundfontPath == targetSoundfontPath) {
            return;
        }
        if (!this.synth) {
            return;
        }
        if (this.loadingSoundfont) {
            return;
        }
        var synth = this.synth;
        var mod = this.module;
        var FS = mod.FS;
        this.loadingSoundfont = true;
        this.soundfontPath = targetSoundfontPath;
        var sf = this.searchForSoundfont(targetSoundfontPath);
        if (!sf) {
            this.loadingSoundfont = false;
            return;
        }

        try{
            synth.soundBankManager.deleteSoundBank("main");
        }catch(e){}
        try{
            synth.soundBankManager.addSoundBank(
                SoundBankLoader.fromArrayBuffer(sf.buffer || sf),
                "main",
                true
            );
            await synth.ready;
        }catch(e){
            dialog.alert("Soundfont error "+e);
        }
        this.loadingSoundfont = false;
    }

    handleSongData(midiContent) {
        var { BasicMIDI } = SpessaSynth;
        try{
            var seq = this.seq;
            seq.pause();
            var midi = BasicMIDI.fromArrayBuffer(midiContent);
            window.seq = seq;
            window.midi = midi;
            seq.loadNewSongList([midi]);
        }catch(e){
            dialog.alert(`MIDI Load error: ${e}`);
        }
    }

    async initWebMidi() {
        if (this.externalMidiInitialized) {
            return;
        }
        this.externalMidiInitialized = true;
        try{
            this.midiAccess = await navigator.requestMIDIAccess(MIDI_ACCESS_OPTIONS);
        }catch(e){
            this.externalMidiInitialized = false;
            console.error(`Midi Access Error! `,e);
            return;
        }

        var outputs = Array.from(this.midiAccess.outputs.values());
        if (outputs.length == 0) {
            console.warn("No MIDI output devices found.");
            return;
        }
        this.midiOutputs = this.midiAccess.outputs;
        this.externalMidiInitialized = true;
    }

    stopMidiNotes() {
        var seq = this.seq;
        var wasPlaying = !seq.paused;
        seq.pause();
        //Process two ticks to be safe.
        var ticks = 0;
        while (ticks < 10) {
            seq.processTick();
            ticks += 1;
        }
        if (wasPlaying) {
            seq.play();
            //seq.processTick();
        }
    }

    handleMidiMessage(message, outputNum) {
        var activePlayer = this.activePlayer;
        var synth = this.synth;
        if (message[0] === 0xF0) {
            return;
        }
        switch (activePlayer) {
            case (MIDI_PLAYER.NATIVE): {
                if (!this.midiOutputs) {
                    return;
                }
                var midiOutput = this.midiOutputs.get(outputNum) || this.midiOutputs.values().next().value;
                if (!midiOutput) {
                    return;
                }
                midiOutput.send(message);
                break;
            }
            case (MIDI_PLAYER.SYNTH): {
                synth.processMessage(message);
                break;
            }
            case (MIDI_PLAYER.TINYSYNTH): {
                var tinySynth = this.tinySynth;
                if (!tinySynth) {
                    break;
                }
                tinySynth.send(message);
                break;
            }
            case (MIDI_PLAYER.GMIDI): {
                var gsynth = this.gsynth;
                if (gsynth) {
                    gsynth.sendMidi(message);
                }
                break;
            }
            case (MIDI_PLAYER.OPL3): {
                handleOPL3Message(this.opl3,message);
                break;
            }
        }
    }

    handleSeqEvent({type, data}) {
        var activePlayer = this.activePlayer;
        var synth = this.synth;
        //var tinySynth = this.tinySynth;
        if (type == "midiMessage") {
            this.handleMidiMessage(data.message, data.outputNum);
        }
    }

    SetSoundfontPath(soundfontPath) {
        this.handleSoundfontPath(soundfontPath);
    }

    SetMidiPlayer(midiPlayer) {
        if (this.activePlayer == midiPlayer) {
            return;
        }

        var mod = this.module;
        var seq = this.seq;
        var synth = this.synth;
        this.stopMidiNotes(); //Actually send stop commands properly.

        switch (midiPlayer) {
            case (MIDI_PLAYER.NATIVE): {
                this.initWebMidi();
                break;
            }
            case (MIDI_PLAYER.SYNTH): {
                //Nothing to really do since initialized at start.
                break;
            }
            case (MIDI_PLAYER.TINYSYNTH): {
                //Nothing to really do since initialized at start.
                break;
            }
            case (MIDI_PLAYER.GMIDI): {
                var gsynth = this.gsynth;
                try{
                    var file = mod.FS.readFile(GSYNTH_PATH);
                    if (!this.gsynthLoaded) {
                        gsynth.loadGSF(file);
                        this.gsynthLoaded = true;
                    }
                }catch(e){}
                break;
            }
        }

        this.activePlayer = midiPlayer;
    }

    _findLoopPoint() {
        for (var track of midiFile.tracks) {
            for (var event of track.events) {
                if (event.type === 'meta' && (event.subtype === 'marker' || event.subtype === 'text')) {
                    var text = event.text.trim().toLowerCase();
                    if (text.includes('loopstart') || text === 'loop' || text === 'a') {
                        this.loopStartTick = event.tick;
                        console.info("Found custom loop start at tick:", this.loopStartTick);
                    }
                }
            }
        }
    }

    LoadMidi(data_ptr, size, loopPoint) {
        var mod = this.module;
        var content = new Uint8Array(mod.HEAPU8.slice(data_ptr, data_ptr + size));
        this.handleSongData(content.buffer);
        this.sentLoopCallback = false;
        console.log("Loop point: "+this.loopPoint);
        this.loopPoint = loopPoint;
    }

    /*
        This provides loop point as second argument,
        but we don't even need it because we already have it.
    */
    Play(isLooped) {
        var seq = this.seq;
        if (seq.paused) {
            seq.play();
        }

        this.looped = !!isLooped;
        console.log("Will loop: ", this.looped);
        if (this.looped) {
            seq.setTimeTo(this.loopPoint);
        }
    }

    Pause() {
        var seq = this.seq;
        if (!seq.paused) {
            seq.pause();
        }
    }

    Resume() {
        var seq = this.seq;
        if (seq.paused) {
            seq.play();
        }
    }

    Halt() {
        var seq = this.seq;
        if (!seq.paused) {
            seq.pause();
        }
        seq.loadNewSongList([]);
        seq.processTick();
    }

    SetVolume(volume) {
        //SRB2 uses mixer volume, a value between 0 to 128, 128 being 100% volume.
        var volumeDecimal = volume / 128;
        this.gainEffect = volumeDecimal * (200 / 100); //Add an additional 50% so that the quiet soundfonts can have volume boost.

        if (this.gsynth) {
            this.gsynth.globalVolume = volumeDecimal;
        }
        if (this.tinySynth) {
            this.tinySynth.setMasterVol(volumeDecimal);
        }
    }

    GetPlaybackProgress() {
        return this.seq.currentTime;
    }
}

module.exports = SRB2WebMidi;