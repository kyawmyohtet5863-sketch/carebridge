import 'package:flutter/widgets.dart';

import 'app/app.dart';
import 'app/config.dart';
import 'core/api/api_client.dart';
import 'core/auth/session.dart';
import 'core/storage/device_store.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(CareBridgeApp(session: Session(ApiClient(apiUrl()), PhoneStore())));
}
