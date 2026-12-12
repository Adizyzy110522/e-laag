// Every test gets an in-memory SecureStore, a fake API and a fake router, so nothing touches
// the phone's keychain, the network or real navigation.
jest.mock("expo-secure-store", () => {
  const { memoryStore } = require("./src/__tests__/fakes");
  return {
    getItemAsync: jest.fn(async (k) => memoryStore.get(k) ?? null),
    setItemAsync: jest.fn(async (k, v) => void memoryStore.set(k, v)),
    deleteItemAsync: jest.fn(async (k) => void memoryStore.delete(k)),
  };
});
// Screen tests run against the fake API in live mode; local mode has its own tests.
jest.mock("./src/config", () => ({ ...jest.requireActual("./src/config"), DATA_MODE: "live" }));
jest.mock("expo-sqlite/kv-store", () => {
  const data = new Map();
  return { __esModule: true, default: { getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v) } };
});
jest.mock("./src/api", () => {
  const actual = jest.requireActual("./src/api");
  const { fakeApi } = require("./src/__tests__/fakes");
  return { ...actual, createApi: () => fakeApi };
});
jest.mock("expo-router", () => {
  const router = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(() => ({})),
    useSegments: jest.fn(() => []),
    useFocusEffect: (cb) => require("react").useEffect(cb, []),
    useNavigation: jest.fn(() => ({ addListener: jest.fn(() => jest.fn()), dispatch: jest.fn() })),
    usePreventRemove: jest.fn(() => jest.fn()),
    Stack: { Screen: () => null },
  };
});
// Screens read the phone's safe areas (notch, home bar); the library ships a test stand-in.
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
// The phone's clock picker: a stand-in that shows up as "time-picker", so a test can call its
// onChange the way the real dialog would.
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: (props) => require("react").createElement(View, { testID: "time-picker", ...props }) };
});
// Gallery and camera: cancelled unless a test says otherwise.
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
// Phone storage: files "copy" instantly into file:///docs/.
jest.mock("expo-file-system", () => {
  const join = (parent, name) => `${parent.uri.replace(/\/?$/, "/")}${name}`;
  class Directory {
    constructor(parent, name) {
      this.uri = join(parent, name);
    }
    create() {}
  }
  class File {
    constructor(parentOrUri, name) {
      this.uri = name === undefined ? parentOrUri : join(parentOrUri, name);
    }
    async copy() {}
    async bytes() {
      return new Uint8Array([0xff, 0xd8, 0xff]);
    }
  }
  return { Paths: { document: { uri: "file:///docs/" } }, Directory, File };
});
// The map: a stand-in "map" view whose onPress a test can call, and a ref whose road query
// returns whatever the test set with __setFeatures.
jest.mock("@maplibre/maplibre-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  let features = [];
  let lastQuery = null;
  let zoom = 15;
  const Map = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      getZoom: async () => zoom,
      queryRenderedFeatures: async (...args) => {
        lastQuery = args;
        return features;
      },
    }));
    return React.createElement(View, { testID: "map", ...props });
  });
  const Plain = (props) => React.createElement(View, props);
  return {
    Map,
    Camera: Plain,
    Marker: Plain,
    __setFeatures: (f) => (features = f),
    __lastQuery: () => lastQuery,
    __setZoom: (z) => (zoom = z),
  };
});
// The bundled map files aren't available in tests.
jest.mock("./src/map/tiles", () => ({ getOfflineTilesUrl: async () => "pmtiles://test.pmtiles" }));
jest.mock("./src/map/glyphs", () => ({ LABEL_FONT: "NotoSansMedium", getGlyphsUrl: async () => "file:///glyphs/{fontstack}/{range}.pbf" }));
jest.mock("./src/map/townData", () => ({ loadTowns: () => require("../mobile/assets/map/region8-towns.json") }));

// The image shrinker: tests set the picked photo's size, then read back what was asked of it.
jest.mock("expo-image-manipulator", () => {
  const state = { width: 4000, height: 3000, n: 0 };
  const mod = {
    SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
    __setSize: (w, h) => {
      state.width = w;
      state.height = h;
    },
    __last: null,
    ImageManipulator: {
      manipulate: jest.fn(() => {
        const save = jest.fn(async () => ({ uri: `file:///cache/shrunk-${++state.n}.jpg`, width: 0, height: 0 }));
        const ctx = {
          resize: jest.fn(() => ctx),
          renderAsync: jest.fn(async () => ({ width: state.width, height: state.height, saveAsync: save })),
        };
        mod.__last = { resize: ctx.resize, save };
        return ctx;
      }),
    },
  };
  return mod;
});

// expo/fetch is only used to hand the real client a fetch; tests give it their own.
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
