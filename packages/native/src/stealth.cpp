/**
 * Native addon for Windows stealth features.
 * - SetWindowDisplayAffinity: hide window from screen capture
 * - Process title override
 */

#include <node_api.h>

#ifdef _WIN32
#include <windows.h>
#endif

/**
 * setWindowDisplayAffinity(hwndBuffer, affinity)
 * hwndBuffer: Buffer containing the native window handle (HWND)
 * affinity: number (0x11 = WDA_EXCLUDEFROMCAPTURE)
 *
 * Returns true if successful.
 */
static napi_value SetWindowDisplayAffinity(napi_env env, napi_callback_info info) {
  napi_value result;
  napi_get_boolean(env, false, &result);

#ifdef _WIN32
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);

  if (argc < 2) return result;

  // Get HWND from buffer
  void* data;
  size_t length;
  napi_get_buffer_info(env, args[0], &data, &length);
  if (length < sizeof(HWND)) return result;
  HWND hwnd = *reinterpret_cast<HWND*>(data);

  // Get affinity value
  int64_t affinity;
  napi_get_value_int64(env, args[1], &affinity);

  BOOL ok = SetWindowDisplayAffinity(hwnd, static_cast<DWORD>(affinity));
  napi_get_boolean(env, ok != 0, &result);
#endif

  return result;
}

/**
 * setProcessTitle(title)
 * Override process title/name visible in Task Manager.
 */
static napi_value SetProcessTitle(napi_env env, napi_callback_info info) {
  napi_value result;
  napi_get_boolean(env, false, &result);

#ifdef _WIN32
  size_t argc = 1;
  napi_value args[1];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);

  if (argc < 1) return result;

  char title[256];
  size_t titleLen;
  napi_get_value_string_utf8(env, args[0], title, sizeof(title), &titleLen);

  BOOL ok = SetConsoleTitleA(title);
  napi_get_boolean(env, ok != 0, &result);
#endif

  return result;
}

static napi_value Init(napi_env env, napi_value exports) {
  napi_value fn;

  napi_create_function(env, nullptr, 0, SetWindowDisplayAffinity, nullptr, &fn);
  napi_set_named_property(env, exports, "setWindowDisplayAffinity", fn);

  napi_create_function(env, nullptr, 0, SetProcessTitle, nullptr, &fn);
  napi_set_named_property(env, exports, "setProcessTitle", fn);

  return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
