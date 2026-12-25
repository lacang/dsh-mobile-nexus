#!/usr/bin/env python3
"""Expand the generated App/Info.plist variables and add the keys xcodebuild normally injects."""
import plistlib
import sys

src, dst = sys.argv[1], sys.argv[2]
with open(src, "rb") as f:
    d = plistlib.load(f)

d["CFBundleDevelopmentRegion"] = "en"
d["CFBundleExecutable"] = "Nexus"
d["CFBundleIdentifier"] = "com.tianshu.nexus"
d["CFBundleName"] = "Nexus"
d["CFBundleDisplayName"] = d.get("CFBundleDisplayName", "天枢")
d["CFBundlePackageType"] = "APPL"
d["CFBundleInfoDictionaryVersion"] = "6.0"
d["CFBundleShortVersionString"] = "0.4.0"
d["CFBundleVersion"] = "3"
d["CFBundleSupportedPlatforms"] = ["iPhoneOS"]
d["MinimumOSVersion"] = "17.0"
d["LSRequiresIPhoneOS"] = True
d["UIDeviceFamily"] = [1]
d["UIRequiredDeviceCapabilities"] = ["arm64"]
d["DTPlatformName"] = "iphoneos"
d["DTSDKName"] = "iphoneos26.1"
d["DTCompiler"] = "com.apple.compilers.llvm.clang.1_0"
d["DTSDKBuild"] = "23B77"
d["DTPlatformVersion"] = "26.1"
d["DTXcode"] = "2611"
d["DTXcodeBuild"] = "17B100"
d["ITSAppUsesNonExemptEncryption"] = False
d.setdefault("UISupportedInterfaceOrientations", [
    "UIInterfaceOrientationPortrait",
    "UIInterfaceOrientationLandscapeLeft",
    "UIInterfaceOrientationLandscapeRight",
])
d.setdefault("CFBundleIcons", {
    "CFBundlePrimaryIcon": {"CFBundleIconFiles": ["AppIcon60x60"]},
})
d.setdefault("CFBundleIconFiles", ["AppIcon60x60"])
d["CFBundleURLTypes"] = [{
    "CFBundleURLName": "com.tianshu.nexus",
    "CFBundleURLSchemes": ["nexus"],
}]
with open(dst, "wb") as f:
    plistlib.dump(d, f)
