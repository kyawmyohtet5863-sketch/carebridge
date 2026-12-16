import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// What the API answered instead of data (docs/API_CONVENTIONS.md):
/// `{ message, code, errors, error_codes }`.
class ApiException implements Exception {
  const ApiException(
    this.status,
    this.message, {
    this.code,
    this.errors = const {},
    this.errorCodes = const {},
  });

  final int status;

  /// English text from the server.
  final String message;

  /// Stable code for the whole error, e.g. "not_found".
  final String? code;

  /// English messages per field (422), and their stable codes.
  final Map<String, List<String>> errors;
  final Map<String, List<String>> errorCodes;

  bool get signedOut => status == 401;

  @override
  String toString() => 'ApiException($status, $code)';
}

/// No usable answer: no connection, too slow, or not from CareBridge (for
/// example the sign-in page of a public Wi-Fi).
class NetworkException implements Exception {
  const NetworkException();
}

/// JSON in and out for the Laravel API. Holds no account: callers pass the token.
class ApiClient {
  ApiClient(
    this.baseUrl, {
    http.Client? client,
    this.timeout = const Duration(seconds: 20),
  }) : _client = client ?? http.Client();

  final String baseUrl;
  final Duration timeout;
  final http.Client _client;

  Future<Map<String, dynamic>> send(
    String method,
    String path, {
    Map<String, Object?>? body,
    String? token,
  }) async {
    final request = http.Request(method, Uri.parse('$baseUrl$path'));
    request.headers['Accept'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }

    final http.Response response;
    try {
      response = await _client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(timeout);
    } on Exception {
      throw const NetworkException();
    }
    if (response.statusCode == 204) return const {};

    final Object? payload;
    try {
      payload = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw const NetworkException();
    }
    if (payload is! Map<String, dynamic>) throw const NetworkException();
    if (response.statusCode >= 200 && response.statusCode < 300) return payload;

    throw ApiException(
      response.statusCode,
      payload['message'] as String? ?? 'Request failed.',
      code: payload['code'] as String?,
      errors: _lists(payload['errors']),
      errorCodes: _lists(payload['error_codes']),
    );
  }

  static Map<String, List<String>> _lists(Object? value) => {
    if (value is Map)
      for (final MapEntry(:key, value: list) in value.entries)
        if (list is List) '$key': [for (final item in list) '$item'],
  };
}
