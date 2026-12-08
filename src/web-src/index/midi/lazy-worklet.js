
var WorkletData = null;
var promise = null;

async function importWorkletData() {
    var _AUDIO_WORKLET = await import("!!raw-loader!./audio-worklet.js");
    var AUDIO_WORKLET = _AUDIO_WORKLET.default || _AUDIO_WORKLET;
    WorkletData = AUDIO_WORKLET;
}

function loadWorklet() {
    if (!promise) {
        promise = importWorkletData();
    }
    return promise;
}

function getWorkletData() {
    return WorkletData;
}

module.exports = {
    loadWorklet,
    getWorkletData
};
