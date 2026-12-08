// The docs pages keep their own formatting: 4 spaces and 120 columns. Code examples inside a page are left as
// written, so they can follow the application's own style.
const config = {
    trailingComma: "es5",
    tabWidth: 4,
    semi: true,
    printWidth: 120,
    singleQuote: false,
    overrides: [
        {
            files: ["*.md", "*.mdx"],
            options: { embeddedLanguageFormatting: "off" },
        },
    ],
};

export default config;
