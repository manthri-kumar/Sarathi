import { getApiUrl } from "./config";

describe("API URL selection", () => {
  test("uses the configured deployment API origin when supplied", () => {
    expect(getApiUrl({ nodeEnv: "production", configuredUrl: "https://api.example.com/" })).toBe("https://api.example.com");
  });

  test("selects Render for production and localhost for development by default", () => {
    expect(getApiUrl({ nodeEnv: "production", configuredUrl: "" })).toBe("https://sarathi-backend-7u0y.onrender.com");
    expect(getApiUrl({ nodeEnv: "development", configuredUrl: "" })).toBe("http://localhost:5000");
  });

});
