var ws = require("ws");
var readline = require('node:readline');

var wss = new ws.Server({ port: 5823 });
console.log("Waiting for client to connect...");
wss.on("connection", function connection(ws) {
  var input = process.stdin;
  var output = process.stdout;
    const rl = readline.createInterface({ input, output });
    var timeout = null;
    rl.question('Enter code to execute remotely: ', (codeToExecute) => {
        ws.send(codeToExecute);
        ws.on("message", function incoming(message) {
            console.log("Received output: %s", message);
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                wss.close();
                process.exit();
            },2000);
        });
        rl.close();
    });
});