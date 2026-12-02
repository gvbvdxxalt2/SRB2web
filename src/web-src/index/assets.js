//External script now for easy access.
const ASSET_LIST_NORMAL = require("./assets.json");

//Asset lists:
const ASSET_TYPES = {
  original: ASSET_LIST_NORMAL,
};

//Note to self: change this once you update/merge any updates and change the resources.
const CACHE_NAME = "srb2-assets-v2";

module.exports = {
    ASSET_TYPES,
    CACHE_NAME
};