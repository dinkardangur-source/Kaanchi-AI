import unittest
import xml.etree.ElementTree as ET
from configure_offline import configure_offline,NAME,TOOLS,REQUIRED
class OfflineManifestTest(unittest.TestCase):
    def test_manifest_removes_internet_and_keeps_media_permissions(self):
        root=ET.fromstring(configure_offline('<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.INTERNET"/><application/></manifest>'))
        perm={node.get(NAME):node for node in root.findall("uses-permission")}
        self.assertTrue(set(REQUIRED)<=set(perm))
        self.assertEqual(perm['android.permission.INTERNET'].get('{'+TOOLS+'}node'),'remove')
        intents={x.get(NAME) for x in root.findall('queries/intent/action')}
        self.assertIn("android.speech.RecognitionService",intents)
        self.assertIn("android.intent.action.TTS_SERVICE",intents)
