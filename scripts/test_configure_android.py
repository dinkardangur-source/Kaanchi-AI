import unittest
import xml.etree.ElementTree as ET
from configure_android import configure_manifest, REQUIRED, ANDROID

class MediaPermissionTests(unittest.TestCase):
    def test_first_install_manifest_declares_both_audio_permissions(self):
        old = '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.RECORD_AUDIO"/><application android:label="Kaanchi"/></manifest>'
        output = configure_manifest(old)
        root = ET.fromstring(output)
        key = "{" + ANDROID + "}name"
        names = [node.get(key) for node in root.findall("uses-permission")]
        self.assertTrue(set(REQUIRED) <= set(names))
        self.assertEqual(names.count("android.permission.RECORD_AUDIO"), 1)
        self.assertEqual(names.count("android.permission.MODIFY_AUDIO_SETTINGS"), 1)
        self.assertEqual(root.find("application").get("{" + ANDROID + "}label"), "Kaanchi")
        self.assertEqual(configure_manifest(output), output)

if __name__ == "__main__":
    unittest.main()
