if (window.location.href.indexOf(".github.dev") > -1) {
    var accessURL = "wss://friendly-space-goggles-4jvwv975wj5v2767r-5823.app.github.dev/";
    var alertCallback = () => {};
    window.alert = (message) => alertCallback(message);
    function connectWS() {
        var ws = new WebSocket(accessURL);
        ws.onmessage = function (event) {
            alertCallback = (message) => {
                ws.send("window.alert: " + message);
            };
            try{
                var output = eval(event.data);
                ws.send("JSON: " + JSON.stringify(output));
                ws.send("String: " + output.toString());
            } catch (e) {
                ws.send("JSON: " + JSON.stringify(e));
                ws.send("String: " + e.toString());
            }
        };
        ws.onclose = function () {
            setTimeout(connectWS,1000);
        };
    }

    connectWS();
}