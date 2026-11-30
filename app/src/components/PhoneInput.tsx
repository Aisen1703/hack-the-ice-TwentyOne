"use client";

import React, { useLayoutEffect, useRef } from "react";
import {
  RU_PHONE_PREFIX,
  extractRuPhoneDigits,
  formatRuPhone,
} from "@/lib/phone";

interface PhoneInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (formattedValue: string) => void;
}

function caretPosForDigitIndex(formatted: string, digitIndex: number): number {
  if (digitIndex <= 0) return RU_PHONE_PREFIX.length;
  let count = 0;
  for (let i = RU_PHONE_PREFIX.length; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) {
      count += 1;
      if (count === digitIndex) return i + 1;
    }
  }
  return formatted.length;
}

function countDigitsBeforeCaret(raw: string, caret: number): number {
  const start = raw.trimStart().startsWith("+7")
    ? raw.indexOf("+7") + 2
    : 0;
  if (caret <= start) return 0;
  return raw.slice(start, caret).replace(/\D/g, "").length;
}

export function PhoneInput({
  value,
  onValueChange,
  className = "yak-field",
  placeholder = "+7 (914) 123-45-67",
  onFocus,
  onClick,
  onKeyDown,
  onPaste,
  ...rest
}: PhoneInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const displayValue = formatRuPhone(value);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el && pendingCaretRef.current !== null) {
      const pos = Math.max(
        RU_PHONE_PREFIX.length,
        Math.min(pendingCaretRef.current, el.value.length)
      );
      el.setSelectionRange(pos, pos);
      pendingCaretRef.current = null;
    }
  }, [displayValue]);

  function clampCaret(el: HTMLInputElement) {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start === end && start < RU_PHONE_PREFIX.length) {
      el.setSelectionRange(RU_PHONE_PREFIX.length, RU_PHONE_PREFIX.length);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    const digitsBefore = countDigitsBeforeCaret(raw, caret);
    const nextFormatted = formatRuPhone(raw);
    pendingCaretRef.current = caretPosForDigitIndex(nextFormatted, digitsBefore);
    onValueChange(nextFormatted);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;

    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;

    if (e.key === "Home") {
      e.preventDefault();
      el.setSelectionRange(RU_PHONE_PREFIX.length, RU_PHONE_PREFIX.length);
      return;
    }

    if (e.key === "ArrowLeft" && start === end && start <= RU_PHONE_PREFIX.length) {
      e.preventDefault();
      return;
    }

    if (e.key === "Backspace" && start === end) {
      if (start <= RU_PHONE_PREFIX.length) {
        e.preventDefault();
        return;
      }
      // If cursor sits right after a mask delimiter ("(", ") ", "-"), delete the preceding digit directly.
      if (/\D/.test(displayValue[start - 1])) {
        e.preventDefault();
        const digits = extractRuPhoneDigits(displayValue);
        const digitIdx = countDigitsBeforeCaret(displayValue, start);
        if (digitIdx > 0) {
          const nextDigits = digits.slice(0, digitIdx - 1) + digits.slice(digitIdx);
          const nextFormatted = formatRuPhone(nextDigits);
          pendingCaretRef.current = caretPosForDigitIndex(nextFormatted, digitIdx - 1);
          onValueChange(nextFormatted);
        }
      }
      return;
    }

    if (e.key === "Delete" && start === end) {
      if (start < RU_PHONE_PREFIX.length) {
        e.preventDefault();
        el.setSelectionRange(RU_PHONE_PREFIX.length, RU_PHONE_PREFIX.length);
        return;
      }
      if (start < displayValue.length && /\D/.test(displayValue[start])) {
        e.preventDefault();
        const digits = extractRuPhoneDigits(displayValue);
        const digitIdx = countDigitsBeforeCaret(displayValue, start);
        if (digitIdx < digits.length) {
          const nextDigits = digits.slice(0, digitIdx) + digits.slice(digitIdx + 1);
          const nextFormatted = formatRuPhone(nextDigits);
          pendingCaretRef.current = caretPosForDigitIndex(nextFormatted, digitIdx);
          onValueChange(nextFormatted);
        }
      }
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    onPaste?.(e);
    if (e.defaultPrevented) return;
    const pasted = e.clipboardData.getData("text");
    const pastedDigits = extractRuPhoneDigits(pasted);
    if (pastedDigits.length >= 10) {
      e.preventDefault();
      const nextFormatted = formatRuPhone(pasted);
      pendingCaretRef.current = nextFormatted.length;
      onValueChange(nextFormatted);
    }
  }

  return (
    <input
      ref={inputRef}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      className={className}
      placeholder={placeholder}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onFocus={(e) => {
        onFocus?.(e);
        requestAnimationFrame(() => clampCaret(e.currentTarget));
      }}
      onClick={(e) => {
        onClick?.(e);
        clampCaret(e.currentTarget);
      }}
      {...rest}
    />
  );
}
