# Android Capacitor Bridge for UIDAI Face RD (`in.gov.uidai.facerd`)

1. Copy `FaceRdPlugin.java` into your Capacitor Android project under:
   `android/app/src/main/java/com/suryoday/msme/plugins/FaceRdPlugin.java`
   (Update the `package` line if your Android `applicationId` differs.)

2. Register `FaceRdPlugin.class` in `MainActivity.java`:
   ```java
   import com.suryoday.msme.plugins.FaceRdPlugin;

   public class MainActivity extends BridgeActivity {
     @Override
     public void onCreate(Bundle savedInstanceState) {
       registerPlugin(FaceRdPlugin.class);
       super.onCreate(savedInstanceState);
     }
   }
   ```

3. Ensure `AndroidManifest.xml` includes `<queries>` for Android 11+ package visibility:
   ```xml
   <queries>
     <package android:name="in.gov.uidai.facerd" />
   </queries>
   ```
