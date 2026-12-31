import type { ExpoConfig } from "expo/config";

// Change these before the first store build: they are permanent once published.
const BUNDLE_ID = "com.caloriemate.app";
const apple = process.env.EXPO_PUBLIC_ENABLE_APPLE_SIGN_IN === "true";

const config: ExpoConfig = {
  name: "CalorieMate",
  slug: "caloriemate",
  version: "1.0.0",
  scheme: "caloriemate",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    usesAppleSignIn: apple,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#15803d" },
    permissions: [
      "android.permission.health.READ_STEPS",
    ],
  },
  extra: {
    eas: { projectId: "cbd8135d-aed1-4c4f-98e9-c75d9f4d1759" },
  },
  owner: "caloriemate",
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-web-browser",
    "expo-sensors",
    "react-native-health-connect",
    [
      "expo-build-properties",
      {
        android: { minSdkVersion: 26 },
      },
    ],
    ["expo-splash-screen", { image: "./assets/adaptive-icon.png", backgroundColor: "#15803d", imageWidth: 200 }],
    [
      "expo-image-picker",
      {
        cameraPermission: "CalorieMate uses the camera to photograph your food for analysis.",
        photosPermission: "CalorieMate reads the photo you choose so it can analyse your food.",
        // microphonePermission must be omitted (not false) so the OS can grant
        // microphone access for speech recognition without blocking camera use.
      },
    ],
    [
      "expo-speech-recognition",
      {
        microphonePermission: "CalorieMate uses the microphone to let you describe your meals by voice.",
        speechRecognitionPermission: "CalorieMate uses speech recognition to convert your voice into a meal description.",
      },
    ],
    ...(apple ? ["expo-apple-authentication"] : []),
  ],
  experiments: { typedRoutes: false },
};

export default config;
