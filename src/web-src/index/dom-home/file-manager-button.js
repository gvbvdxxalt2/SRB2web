var FILE_IMAGES = require("../../filemanager/images.js");

module.exports = [
  {
    element: "a",
    className: "button fsButton",
    href: "file.html",
    children: [
      {
        element: "img",
        src: FILE_IMAGES.FOLDER,
        style: {
          height: "32px",
        },
      },
      {
        element: "span",
        textContent: "Manage files & addons",
      },
    ],
    gid: "fsButton",
  },
];
