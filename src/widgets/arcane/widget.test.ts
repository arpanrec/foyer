import { describe, expect, it } from "vitest";

import { expectWidgetConfigShape } from "@/test-utils/widget-config";
import widget from "@/widgets/arcane/widget";

describe("arcane widget config", () => {
    it("exports a valid widget config", () => {
        expectWidgetConfigShape(widget);
    });

    it.each(["containers", "images", "updates", "containers_v2", "images_v2", "updates_v2"] as const)(
        "unwraps the data envelope in the %s mapping",
        (mappingName) => {
            const payload = Buffer.from(JSON.stringify({ data: { count: 42 } }));
            expect(widget.mappings[mappingName].map(payload)).toEqual({ count: 42 });
        }
    );
});
