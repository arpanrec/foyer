ARG VARIANT="5.2.7-26-trixie"
FROM mcr.microsoft.com/vscode/devcontainers/javascript-node:${VARIANT}

ARG PNPM_VERSION="12.28.0"
RUN npm install -g pnpm@${PNPM_VERSION}

RUN apt-get update \
   && apt-get -y install --no-install-recommends \
        python3-pip \
        && apt-get clean -y \
        && rm -rf /var/lib/apt/lists/*

ENV PATH="${PATH}:./node_modules/.bin"
