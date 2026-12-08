
var OPL3 = null;
var promise = null;

function getOPL3() {
    return OPL3;
}

async function importOPL3() {
    OPL3 = await import("libadlmidi-js/nuked");
    OPL3 = OPL3.default || OPL3;
    return true;
}

function loadOPL3() {
    if (!promise) {
        promise = importOPL3();
    }
    return promise;
}

module.exports = {
    getOPL3,
    loadOPL3,
};