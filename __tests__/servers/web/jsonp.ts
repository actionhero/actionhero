import axios, { AxiosError } from "axios";
import { Process, config, api } from "./../../../src/index";

const actionhero = new Process();
let url: string;

jest.mock("./../../../src/config/web.ts", () => ({
  __esModule: true,
  test: {
    web: () => {
      return {
        enabled: true,
        automaticRoutes: ["get", "post"],
        secure: false,
        urlPathForActions: "api",
        urlPathForFiles: "public",
        rootEndpointType: "file",
        port: 18080 + parseInt(process.env.JEST_WORKER_ID || "0"),
        matchExtensionMime: true,
        metadataOptions: {
          serverInformation: true,
          requesterInformation: false,
        },
        fingerprintOptions: {
          cookieKey: "sessionID",
        },
      };
    },
  },
}));

describe("Server: Web", () => {
  beforeAll(async () => {
    await actionhero.start();
    url = "http://localhost:" + config.web!.port;
  });

  afterAll(async () => await actionhero.stop());

  describe("JSONp", () => {
    test("can ask for JSONp responses", async () => {
      const response = await axios.get(
        url + "/api/randomNumber?callback=myCallback",
      );
      expect(response.data).toContain("myCallback({");
      expect(response.data).toContain("Your random number is");
    });

    test("JSONp responses cannot be used for XSS", async () => {
      const response = await axios.get(
        url + "/api/randomNumber?callback=alert(%27hi%27);foo",
      );
      expect(response.data).not.toMatch(/alert\(/);
      expect(response.data.indexOf("alert&#39;hi&#39;;foo(")).toEqual(0);
    });

    test.each([
      ["array", "callback[]=myCallback"],
      ["object", "callback[a]=myCallback"],
    ])(
      "a non-string (%s) callback is ignored and does not crash the server",
      async (_type, query) => {
        const response = await axios.get(url + "/api/randomNumber?" + query);
        expect(response.status).toEqual(200);
        expect(response.headers["content-type"]).toMatch(/json/);
        expect(typeof response.data).toEqual("object");
        expect(response.data.randomNumber).toBeGreaterThanOrEqual(0);

        // the server is still up
        const followUp = await axios.get(
          url + "/api/randomNumber?callback=myCallback",
        );
        expect(followUp.data).toContain("myCallback({");
      },
    );

    test("callbackHtmlEscape tolerates non-string input", () => {
      const webServer = api.servers.servers.web as any;
      expect(webServer.callbackHtmlEscape(["x"])).toEqual("");
      expect(webServer.callbackHtmlEscape({ a: 1 })).toEqual("");
    });
  });
});
