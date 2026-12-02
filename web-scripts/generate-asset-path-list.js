var path = require("path");
var fs = require("fs");

const WEB_ASSETS = path.join(__dirname, "../web-assets/");
const OUTPUT_FILE = path.join(__dirname, "../src/web-src/index/assets.json");

const ZIP_TYPES = [
    ".zip"
];

var assetPathList = [];
function scanWebAssets(directory) {
    var files = fs.readdirSync(directory);
    files.forEach(function (file) {
        var filePath = path.join(directory, file);
        var stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
            scanWebAssets(filePath);
        } else {
            var isZipMode = ZIP_TYPES.indexOf("." + file.split(".").pop().toLowerCase().trim()) > -1;
            var relativePath = path.relative(WEB_ASSETS, filePath);
            var relativeDirectory = path.relative(WEB_ASSETS, directory);
            assetPathList.push({
                url: path.join("assets/", relativePath),
                filename: isZipMode ? undefined : relativePath,
                zip: isZipMode ? true : undefined,
                outDir: isZipMode ? relativeDirectory : undefined
            });
        }
    });
}

scanWebAssets(WEB_ASSETS);
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(assetPathList,null,2));
console.log("Asset path list generated and saved to " + OUTPUT_FILE);