# html-unbalanced-tags

**Unbalanced HTML tags**

- Category: html
- Default severity: error

Structural tags must be opened and closed in order.

## Why it matters

A missing </table> or </td> can collapse the layout in Outlook and Gmail.

## Suggested fix

Close every structural tag in the reverse order it was opened.

## Limitations

Optional HTML end tags such as </p>, </li>, </td>, and </tr> are allowed. Unclosed table, div, anchor, and similar structural tags are still reported.
