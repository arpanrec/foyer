ARG VARIANT="5.2.7-26-trixie"
FROM mcr.microsoft.com/vscode/devcontainers/javascript-node:${VARIANT}

ARG PNPM_VERSION="12.28.0"
RUN npm install -g pnpm@${PNPM_VERSION}

ENV PATH="${PATH}:./node_modules/.bin"
