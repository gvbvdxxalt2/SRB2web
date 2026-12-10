var attach = {};
var {Module} = require("../../include-emscripten");

var fflate = require('fflate');

class SRB2WebNet {
  static InitNetwork() {
    if (attach.oninit) {
      attach.oninit();
    }
    return 0;
  }

  static ConnectTo(address, port) {
    if (attach.onconnect) {
      attach.onconnect(address, port);
    }
    return 0;
  }

  static SendPacket(node_id, data_ptr, length) {
    if (attach.onpacket) {
      var uncompressedData = new Uint8Array(Module.HEAPU8.buffer, data_ptr, length);
      var compressedData = fflate.zlibSync(uncompressedData, { level: 1 });
      attach.onpacket(compressedData, node_id);
    }
    return 0;
  }

  static ListenOn(port) {
    if (attach.onlisten) {
      attach.onlisten(port);
    }
    return 0;
  }

  static CloseSocket() {
    if (attach.onclose) {
      attach.onclose();
    }
    return 0;
  }

  static OnNetGet() {
    if (attach.onnetget) {
      attach.onnetget();
    }
  }
}
window.SRB2WebNet = SRB2WebNet;

// Pre-allocate these outside the function to avoid GC hits
var SRB2_Receive = null;
var receiveBufferPtr = null; 
attach.emitPacket = function (data, id, ip) {
  var decompressedData = fflate.unzlibSync(data);
  if (!SRB2_Receive) {
    SRB2_Receive = Module.cwrap("SRB2_NetworkReceive", "void", ["number", "number", "number", "string"]);
  }
  if (!receiveBufferPtr) {
    receiveBufferPtr = Module._malloc(2048);
  }
  Module.HEAPU8.set(decompressedData, receiveBufferPtr);
  SRB2_Receive(receiveBufferPtr, decompressedData.length, +id || 0, ip);
};

attach.emitClose = function (id) {
  try {
    Module.ccall("SRB2_NetworkClosed", "null", ["number"], [id || 0]);
  } catch (e) {}
};

attach.logInSRB2 = function (msg) {
  try {
    if (!Module.ccall) {
      return;
    }
    Module.ccall("SRB2_LOG", "void", ["string"], [msg + "\n"]);
  } catch (e) {}
};

var pendingServerInfoResponses = [];

window.SRB2_ServerInfoResponse = function (info) {
  for (var func of pendingServerInfoResponses) {
    func(info);
  }
};

attach.getServerInfo = function () {
  return new Promise((resolve, reject) => {
    pendingServerInfoResponses.push(resolve);
    try {
      Module.ccall("SRB2_GetServerInfo", "void", [], []);
    } catch (e) {}
  });
};

window.SRB2RequestServerList = function () {
    // 1. Clear any existing cache
    Module.ccall('SRB2_ClearServerList', null, [], []);

    // 2. Add your custom servers one by one
    // Parameters: address, name, version, players, maxplayers, ping, gametype (room ID)
    Module.ccall(
        'SRB2_AddServerToList', 
        null, 
        ['string', 'string', 'string', 'number', 'number', 'number', 'number'], 
        ['127.0.0.1:5029', 'My Web Server', '2.2.10', 1, 32, 15, 1]
    );

    // 3. Finalize and push them into the engine's active list buffer
    Module.ccall('SRB2_FinishServerList', null, [], []);
};

module.exports = attach;
