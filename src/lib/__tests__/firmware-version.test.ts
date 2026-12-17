import assert from "node:assert/strict";
import test from "node:test";
import { isNewerFirmwareVersion } from "../iot/firmware-version";

test("isNewerFirmwareVersion only offers strictly newer firmware", () => {
  assert.equal(isNewerFirmwareVersion("1.2.0", "1.1.0"), true);
  assert.equal(isNewerFirmwareVersion("1.10.0", "1.9.9"), true);
  assert.equal(isNewerFirmwareVersion("1.2", "1.2.0"), false);
  assert.equal(isNewerFirmwareVersion("1.2.0", "1.2.0"), false);
  assert.equal(isNewerFirmwareVersion("1.1.0", "1.2.0"), false); // tidak downgrade
  assert.equal(isNewerFirmwareVersion("1.2.0", ""), true);
});
