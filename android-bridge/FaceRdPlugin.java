package com.suryoday.msme.plugins;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FaceRd")
public class FaceRdPlugin extends Plugin {

  private static final String DEFAULT_PACKAGE = "in.gov.uidai.facerd";
  private static final String DEFAULT_ACTION = "in.gov.uidai.rdservice.face.CAPTURE";

  @PluginMethod
  public void captureFace(PluginCall call) {
    String pidOptionsXml = call.getString("pidOptionsXml");
    if (pidOptionsXml == null || pidOptionsXml.trim().isEmpty()) {
      call.reject("pidOptionsXml is required.");
      return;
    }

    String packageName = call.getString("packageName", DEFAULT_PACKAGE);
    String intentAction = call.getString("intentAction", DEFAULT_ACTION);

    PackageManager pm = getContext().getPackageManager();
    try {
      pm.getPackageInfo(packageName, 0);
    } catch (PackageManager.NameNotFoundException e) {
      call.reject("FACE_RD_NOT_INSTALLED: AadhaarFaceRD app (" + packageName + ") is not installed.");
      return;
    }

    try {
      Intent intent = new Intent(intentAction);
      intent.setPackage(packageName);
      intent.putExtra("request", pidOptionsXml);
      startActivityForResult(call, intent, "onFaceCaptureResult");
    } catch (ActivityNotFoundException e) {
      call.reject("FACE_RD_NOT_INSTALLED: Unable to launch AadhaarFaceRD (" + packageName + ").");
    } catch (Exception e) {
      call.reject("Failed to launch AadhaarFaceRD: " + e.getMessage());
    }
  }

  @ActivityCallback
  private void onFaceCaptureResult(PluginCall call, ActivityResult result) {
    if (call == null) return;

    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
      call.reject("Face authentication was cancelled or failed.");
      return;
    }

    String pidDataXml = result.getData().getStringExtra("response");
    if (pidDataXml == null || pidDataXml.trim().isEmpty()) {
      call.reject("Empty PidData response returned by AadhaarFaceRD.");
      return;
    }

    JSObject ret = new JSObject();
    ret.put("pidDataXml", pidDataXml);
    call.resolve(ret);
  }
}
