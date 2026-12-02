module.exports = [
    {
        element: "div",
        className: "glNotice",
        children: [
            {
                element: "span",
                className: "glNoticeHeader",
                textContent: "OpenGL (And 3D Models) is now supported!"
            },
            {
                element: "br"
            },
            {
                element: "span",
                textContent: "To use it, go to Options > Video Options > Renderer, and press the right button. Models can be enabled by going to Options > Open GL Options..."
            },
            {
                element: "br"
            },
            {
                element: "span",
                textContent: "NOTE: There is still some bugs with switching back into OpenGL mode again, reload if that happens."
            },
        ]
    }
];