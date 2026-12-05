import 'package:flutter/material.dart';

/// Shared palette for the portal's calm, high-contrast glass interface.
abstract final class AppPalette {
  static const midnight = Color(0xFF080D16);
  static const ink = Color(0xFFF0F4FB);
  static const secondaryInk = Color(0xFF9CAAC0);
  static const cobalt = Color(0xFF6EA1FF);
  static const electric = Color(0xFFA08BFF);
  static const sky = Color(0xFF66D2F2);
  static const mint = Color(0xFF65DFC5);
  static const forest = Color(0xFF40C7A4);
  static const amber = Color(0xFFFFBD73);
  static const paper = Color(0xFF0A101A);
  static const shell = Color(0xFF121C2A);
  static const card = Color(0xFF172334);
  static const border = Color(0x33FFFFFF);
  static const danger = Color(0xFFFF7588);
  static const warning = Color(0xFFFFBD73);
  static const success = Color(0xFF65DFC5);
}

abstract final class AppTheme {
  static ThemeData light() {
    const scheme = ColorScheme.dark(
      primary: AppPalette.cobalt,
      onPrimary: Colors.white,
      secondary: AppPalette.electric,
      onSecondary: Colors.white,
      error: AppPalette.danger,
      onError: Colors.white,
      surface: AppPalette.card,
      onSurface: AppPalette.ink,
      surfaceContainerHighest: Color(0xFF202E41),
      outline: AppPalette.border,
    );

    // Inherit the operating system font (SF on Apple devices, Roboto on
    // Android) so the interface feels native and never waits for a web font.
    final platformTypography = Typography.material2021();
    final textTheme = platformTypography.white.copyWith(
      displayLarge: const TextStyle(
        fontSize: 42,
        height: 1.06,
        fontWeight: FontWeight.w700,
        letterSpacing: -1.5,
        color: AppPalette.ink,
      ),
      displayMedium: const TextStyle(
        fontSize: 36,
        height: 1.08,
        fontWeight: FontWeight.w700,
        letterSpacing: -1.2,
        color: AppPalette.ink,
      ),
      displaySmall: const TextStyle(
        fontSize: 32,
        height: 1.1,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.9,
        color: AppPalette.ink,
      ),
      headlineLarge: const TextStyle(
        fontSize: 28,
        height: 1.15,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.6,
        color: AppPalette.ink,
      ),
      headlineMedium: const TextStyle(
        fontSize: 24,
        height: 1.18,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.4,
        color: AppPalette.ink,
      ),
      headlineSmall: const TextStyle(
        fontSize: 20,
        height: 1.2,
        fontWeight: FontWeight.w700,
        color: AppPalette.ink,
      ),
      titleLarge: const TextStyle(
        fontSize: 19,
        height: 1.25,
        fontWeight: FontWeight.w700,
        color: AppPalette.ink,
      ),
      titleMedium: const TextStyle(
        fontSize: 16,
        height: 1.3,
        fontWeight: FontWeight.w600,
        color: AppPalette.ink,
      ),
      titleSmall: const TextStyle(
        fontSize: 14,
        height: 1.35,
        fontWeight: FontWeight.w600,
        color: AppPalette.ink,
      ),
      bodyLarge: const TextStyle(
        fontSize: 16,
        height: 1.5,
        fontWeight: FontWeight.w400,
        color: AppPalette.ink,
      ),
      bodyMedium: const TextStyle(
        fontSize: 14,
        height: 1.45,
        fontWeight: FontWeight.w400,
        color: AppPalette.ink,
      ),
      bodySmall: const TextStyle(
        fontSize: 12,
        height: 1.4,
        fontWeight: FontWeight.w500,
        color: AppPalette.secondaryInk,
      ),
      labelLarge: const TextStyle(
        fontSize: 14,
        height: 1.2,
        fontWeight: FontWeight.w600,
        color: AppPalette.ink,
      ),
      labelMedium: const TextStyle(
        fontSize: 12,
        height: 1.2,
        fontWeight: FontWeight.w600,
        color: AppPalette.secondaryInk,
      ),
    );

    final radius18 = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
    );
    final radius20 = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(20),
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      typography: platformTypography,
      textTheme: textTheme,
      scaffoldBackgroundColor: Colors.transparent,
      splashFactory: InkSparkle.splashFactory,
      visualDensity: VisualDensity.standard,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: AppPalette.ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xFF172334),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 18, vertical: 17),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppPalette.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppPalette.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppPalette.cobalt, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppPalette.danger),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppPalette.danger, width: 1.5),
        ),
        hintStyle: const TextStyle(
          color: AppPalette.secondaryInk,
          fontSize: 14,
          fontWeight: FontWeight.w400,
        ),
        labelStyle: const TextStyle(color: AppPalette.secondaryInk),
        prefixIconColor: AppPalette.secondaryInk,
        suffixIconColor: AppPalette.secondaryInk,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppPalette.cobalt,
          foregroundColor: Colors.white,
          disabledBackgroundColor: AppPalette.cobalt.withValues(alpha: 0.34),
          disabledForegroundColor: Colors.white.withValues(alpha: 0.82),
          elevation: 0,
          minimumSize: const Size(0, 52),
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 15),
          shape: radius18,
          textStyle: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            letterSpacing: -0.1,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, 50),
          foregroundColor: AppPalette.ink,
          side: const BorderSide(color: AppPalette.border),
          backgroundColor: const Color(0xFF1D2A3C),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: radius18,
          textStyle: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          minimumSize: const Size(44, 48),
          foregroundColor: AppPalette.cobalt,
          shape: radius18,
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          foregroundColor: AppPalette.ink,
          minimumSize: const Size(48, 48),
          shape: const CircleBorder(),
        ),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: AppPalette.card,
        surfaceTintColor: Colors.transparent,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(22),
          side: const BorderSide(color: AppPalette.border),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppPalette.shell,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: radius20,
        titleTextStyle: textTheme.titleLarge,
        contentTextStyle: textTheme.bodyMedium,
      ),
      navigationBarTheme: NavigationBarThemeData(
        height: 76,
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        shadowColor: Colors.transparent,
        indicatorColor: AppPalette.cobalt.withValues(alpha: 0.13),
        indicatorShape: const StadiumBorder(),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            fontSize: 12,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w700
                : FontWeight.w500,
            color: states.contains(WidgetState.selected)
                ? AppPalette.cobalt
                : AppPalette.secondaryInk,
          ),
        ),
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            size: 22,
            color: states.contains(WidgetState.selected)
                ? AppPalette.cobalt
                : AppPalette.secondaryInk,
          ),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: Colors.transparent,
        indicatorColor: AppPalette.cobalt.withValues(alpha: 0.13),
        selectedIconTheme: const IconThemeData(color: AppPalette.cobalt),
        unselectedIconTheme:
            const IconThemeData(color: AppPalette.secondaryInk),
        selectedLabelTextStyle: const TextStyle(
          color: AppPalette.cobalt,
          fontWeight: FontWeight.w700,
        ),
        unselectedLabelTextStyle: const TextStyle(
          color: AppPalette.secondaryInk,
          fontWeight: FontWeight.w500,
        ),
      ),
      listTileTheme: ListTileThemeData(
        iconColor: AppPalette.secondaryInk,
        textColor: AppPalette.ink,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16),
        minVerticalPadding: 12,
        shape: radius18,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: const Color(0xFF1D2A3C),
        selectedColor: AppPalette.cobalt.withValues(alpha: 0.12),
        side: const BorderSide(color: AppPalette.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(99)),
        labelStyle: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          color: AppPalette.ink,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppPalette.shell,
        modalBackgroundColor: AppPalette.shell,
        elevation: 0,
        showDragHandle: true,
        dragHandleColor: Color(0xFF687890),
        modalBarrierColor: Color(0x780B1730),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: AppPalette.midnight,
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        insetPadding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: AppPalette.shell,
        surfaceTintColor: Colors.transparent,
        elevation: 12,
        shape: radius20,
      ),
      dividerTheme: const DividerThemeData(
        color: AppPalette.border,
        thickness: 1,
        space: 1,
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: AppPalette.cobalt,
        linearTrackColor: AppPalette.shell,
        circularTrackColor: AppPalette.shell,
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: AppPalette.cobalt,
        foregroundColor: Colors.white,
        elevation: 6,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      ),
    );
  }
}
