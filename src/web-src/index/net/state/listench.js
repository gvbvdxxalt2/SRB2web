var { getWebsocketURL, PLACEHOLDER_IP } = require("./util.js");
var ErrorCodes = require("./errors.js");
var attachSRB2 = require("../attach.js");
var SimplePeer = require("./simple-peer.js");
var PEERCONFIG = require("./rtc-peerconfig.js");
var {encodeBatch,decodeBatch} = require("./batch-encoder.js");

class ListenChannel {
  constructor(parent, id, ip, rtcConfig, wsId) {
    this.parent = parent;
    this.id = id;
    this.ip = ip;
    this.rtcConfig = rtcConfig;
    this.wsId = wsId;

    this.isOpen = false;
    this.socketOpen = true;
    this.peer = null;
    this.firstNetGet = false;
    this.removeWsConnection = () => {}; //Added in by listen.js
    
    this.messageBatch = [];
    this.messageBatchIncoming = [];
    this.messagesBatched = 0;

    this.init();

    //this.debugLogic();

    console.log(`[Relay ListenChannel]: Handling connection IP: ${ip} ID: ${id} Websocket ID: ${wsId}`);
  }

  debugLogic() {
    let lastBytesSent = 0;
    let lastTimestamp = performance.now();

    function monitorPeerNetwork(peer) {
      peer.getStats((err, reports) => {
        if (err || !reports) return;

        let currentBytesSent = 0;
        let currentRTT = 0;

        reports.forEach(report => {
          // Data channel stats hold cumulative bytes sent
          if (report.type === 'data-channel' && report.bytesSent !== undefined) {
            currentBytesSent += report.bytesSent;
          }
          
          // Transport or candidate-pair stats hold round-trip time (RTT)
          if ((report.type === 'transport' || report.type === 'candidate-pair') && 
              report.currentRoundTripTime !== undefined) {
            currentRTT = report.currentRoundTripTime; // in seconds
          }
        });

        const now = performance.now();
        const timeElapsed = (now - lastTimestamp) / 1000; // seconds

        if (timeElapsed > 0 && lastBytesSent > 0) {
          const byteDelta = currentBytesSent - lastBytesSent;
          const kbps = ((byteDelta * 8) / 1000) / timeElapsed;

          console.log(`[WebRTC Stats] Send Rate: ${kbps.toFixed(1)} kbps | RTT: ${(currentRTT * 1000).toFixed(1)} ms`);
        }

        lastBytesSent = currentBytesSent;
        lastTimestamp = now;
      });
    }

    // Run every 1 second
    setInterval(() => monitorPeerNetwork(this.peer), 1000);
  }

  netGetHandle() {
    if (this.messageBatchIncoming.length > 0) {
      for (var message of this.messageBatchIncoming) {
        this.handleData(message);
      }
      this.messageBatchIncoming = [];
    }

    if (this.firstNetGet) {
      return;
    }

    this.firstNetGet = true;
    queueMicrotask(() => {
      this.firstNetGet = false;

      if (this.isOpen) {
        var messages = this.messageBatch;
        if (messages.length == 0) {
          messages.length = 0;
          return;
        }
        this.messageBatch = [];

        this.messagesBatched = messages.length;

        var encodedBatch = encodeBatch(messages);
        this.sendToRTC(encodedBatch);
      }
    });
  }

  handleBatchedData(encodedBatch) {
    var messages = decodeBatch(encodedBatch);

    for (var message of messages) {
      this.messageBatchIncoming.push(message);
    }
  }

  wsclosed() {
    if (this.socketOpen) {
      console.log(`[Relay ListenChannel]: Websocket connection closed IP: ${this.ip} ID: ${this.id} Websocket ID: ${this.wsId}`);
    }
    this.socketOpen = false;
    this.removeWsConnection();
    if (!this.isOpen) {
      this.requestDispose();
    }
  }

  wssend(data) { //the host socket share both the status updates and the connection process now.
    if (!this.parent.socket) {
      return;
    }
    this.parent.socket.send(JSON.stringify({
      data,
      id: this.wsId
    }));
  }

  closews() {
    if (!this.parent.socket) {
      return;
    }
    if (!this.socketOpen) {
      return;
    }
    this.socketOpen = false;
    this.parent.socket.send(JSON.stringify({
      disconnect: true,
      id: this.wsId
    }));
    this.removeWsConnection();
  }

  onwsmsg(data) { //message handler.
    try{
      var json = JSON.parse(data);
    }catch(e){}
    if (json.signal) {
      this.peer.signal(json.signal);
    }
  }

  init() {
    var _this = this;
    this.isOpen = true;
    
    this.wssend(JSON.stringify({ rtcConfig: this.rtcConfig }));

    this.peer = new SimplePeer({
      initiator: true,
      trickle: true,
      config: this.parent.rtcConfig,
      ...PEERCONFIG,
    });

    this.peer.on("error", (err) => {});

    this.peer.on("connect", () => {
      console.log(`[Relay ListenChannel]: Peer connection established IP: ${_this.ip} ID: ${_this.id} Websocket ID: ${_this.wsId}`);
      _this.isOpen = true;
      _this.closews(); //close once the handshake is finished.
    });

    this.peer.on("signal", (data) => {
      if (!_this.isOpen) {
        return;
      }
      _this.wssend(JSON.stringify({ signal: data }));
    });

    this.peer.on("close", () => {
      console.log(`[Relay ListenChannel]: Peer connection closed IP: ${_this.ip} ID: ${_this.id} Websocket ID: ${_this.wsId}`);
      _this.closews();
      _this.handleClose();
      _this.isOpen = false;
    });

    this.peer.on("data", (data) => {
      _this.handleBatchedData(data);
    });
  }

  handleData(data) {
    if (this.ondata) {
      this.ondata(data);
    }
  }

  handleClose() {
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (e) {}
      this.peer = null;
    }
    this.closews();
    this.isOpen = false;
    if (this.requestDispose) {
      this.requestDispose();
    }
  }

  dispose() {
    this.isOpen = false;
    if (this.peer) {
      try{
      this.peer.destroy();
      }catch(e){}
      this.peer = null;
    }
    this.closews();
    this.requestDispose = null;
    if (!this.disposed) {
      this.disposed = true;
      console.log(`[Relay ListenChannel]: Channel closed IP: ${this.ip} ID: ${this.id} Websocket ID: ${this.wsId}`);
    }
  }

  send(data) { //recieving message from srb2.
    if (this.isOpen && this.peer) {
      this.messageBatch.push(data);
      return;
    }
  }

  sendToRTC(data) {
    if (this.isOpen && this.peer) {
      try {
        this.peer.send(data);
      } catch (e) {}
      return;
    }
  }
}

module.exports = ListenChannel;
