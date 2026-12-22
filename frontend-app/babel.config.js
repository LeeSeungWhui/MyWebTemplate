module.exports = function (api) {
    api.cache(true);
    const catalog = filename => filename?.startsWith(`${__dirname}/src/`) && filename.endsWith('.jsx');
    return {
        overrides: [
            {
                test: catalog,
                presets: [
                    ["babel-preset-expo", { jsxImportSource: "nativewind" }],
                    "nativewind/babel",
                ],
            },
            {
                exclude: catalog,
                presets: ["babel-preset-expo"],
            },
        ],
    };
};