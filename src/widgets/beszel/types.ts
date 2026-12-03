export type BeszelOptions = {
    systemId?: string;
    version?: number;
};

export type BeszelSystem = {
    id: string;
    name: string;
    status: string;
    updated: number;
    info: {
        cpu: number;
        mp: number;
        dp: number;
        bb: number;
        // Optional fields that depend on the Beszel version and what the agent can read
        dt?: number | undefined; // highest temperature, in °C
        la?: [number, number, number] | undefined; // load averages over 1, 5 and 15 minutes
        g?: number | undefined; // GPU usage percent
        u?: number | undefined; // uptime in seconds
        sv?: [number, number] | undefined; // services: total, failed
        pu?: [number, number] | undefined; // package updates: available, security
        bat?: [number, number] | undefined; // battery: percent, state
        v?: string | undefined; // agent version
    };
};

export type BeszelSystems = {
    items?: BeszelSystem[];
    totalItems: number;
};

export type BeszelAuthReply = {
    token?: string;
};
