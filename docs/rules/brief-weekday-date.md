# brief-weekday-date

**Weekday does not match the date**

- Category: brief
- Default severity: error

A named weekday must match the calendar date beside it.

## Why it matters

Friday, October 16 is wrong when that date is a Thursday, and recipients notice.

## Suggested fix

Correct the weekday or the date. Pass --now so the year is unambiguous in tests.

## Limitations

When the year is omitted, PreMailCheck uses the year of --now or the current year.
