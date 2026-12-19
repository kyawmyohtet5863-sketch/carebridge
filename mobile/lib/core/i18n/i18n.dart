import '../../generated/messages.g.dart';
import '../api/api_client.dart';

/// The two confirmed languages (planning report v1.1, section 6).
enum AppLocale {
  en('English'),
  my('မြန်မာ');

  const AppLocale(this.label);

  /// Its name in its own language.
  final String label;

  static AppLocale? parse(Object? code) =>
      values.where((locale) => locale.name == code).firstOrNull;
}

/// Interface text in one language. Text people wrote is never translated.
class I18n {
  const I18n(this.locale);

  final AppLocale locale;

  String t(String key, [Map<String, Object> values = const {}]) {
    final text = _find(key) ?? key;
    return text.replaceAllMapped(
      RegExp(r'\{(\w+)\}'),
      (m) => values.containsKey(m[1]) ? '${values[m[1]]}' : m[0]!,
    );
  }

  String? _find(String key) =>
      messages[locale.name]![key] ?? messages['en']![key];

  /// `key.one` or `key.other`.
  String count(String one, String other, int count) =>
      count == 1 ? t(one) : t(other, {'count': count});

  /// "17 December" from "2026-12-17", the same day wherever the phone is.
  String dayAndMonth(String isoDate) {
    final [_, month, day] = isoDate.split('-').map(int.parse).toList();
    final name = monthNames[locale.name]![month - 1];
    return locale == AppLocale.my ? '$name $day' : '$day $name';
  }

  /// "17 December 2026" from "2026-12-17", or from a moment such as
  /// "2026-12-17T02:30:00+00:00": the day it was where the phone is.
  String date(String iso) {
    final day = iso.length == 10
        ? iso
        : DateTime.parse(iso).toLocal().toIso8601String().substring(0, 10);
    final year = day.substring(0, 4);
    return locale == AppLocale.my
        ? '$year ${dayAndMonth(day)}'
        : '${dayAndMonth(day)} $year';
  }

  /// "November 2026" from "2026-11".
  String month(String yearAndMonth) {
    final [year, month] = yearAndMonth.split('-');
    final name = monthNames[locale.name]![int.parse(month) - 1];
    return locale == AppLocale.my ? '$year $name' : '$name $year';
  }

  /// "Monday, 7 December" from "2026-12-07".
  String weekdayAndDate(String isoDate) {
    final weekday = t(_weekdays[DateTime.parse(isoDate).weekday - 1]);
    final comma = locale == AppLocale.my ? '၊' : ',';
    return '$weekday$comma ${dayAndMonth(isoDate)}';
  }

  static const _weekdays = [
    'weekday.1',
    'weekday.2',
    'weekday.3',
    'weekday.4',
    'weekday.5',
    'weekday.6',
    'weekday.7',
  ];

  String dateRange(String from, String to) =>
      t('common.dateRange', {'from': date(from), 'to': date(to)});

  /// The server's message in English; in Burmese, the text for its stable
  /// code, as the web app does.
  String error(Object error) => switch (error) {
    ApiException(:final message) when locale == AppLocale.en => message,
    ApiException(:final message, :final code) =>
      _find('error.$code') ?? message,
    _ => t('error.network'),
  };

  /// What is wrong with one field, if anything.
  String? fieldError(Object? error, String field) {
    if (error is! ApiException) return null;
    final message = error.errors[field]?.firstOrNull;
    if (message == null || locale == AppLocale.en) return message;
    final code = error.errorCodes[field]?.firstOrNull;
    return _find('validation.$code') ?? message;
  }
}
