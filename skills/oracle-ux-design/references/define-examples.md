# Define examples

Each block shows the agreed content of `docs/UX.md` for a fictional project.

## Website · Museum opening hours

```markdown
# Museum visits

## Finding opening hours

Let visitors compare both sites for one date. Put Opening hours under Visit and link directly to it from each site page. Anyone with a shared link should see the same visit date.

## Date changes

Default to today in the museum’s time zone. Show the full date and offer a typed date alongside the calendar. Keep the date in the URL so Back restores the previous selection.

## Exceptions and recovery

Holiday exceptions take precedence over weekly hours. For a closure, give the next confirmed opening and a link to that date. If the schedule fails to load, retain the chosen date and offer Retry. Reserve “Closed” for a confirmed closure.

Keep focus on the date control after selection and announce the new date and both sites’ hours together. This lets keyboard and screen reader users compare days without navigating back to the control.
```

## Product · Invoice reminders

```markdown
# Billing

## Sending a reminder

Start from an overdue invoice. Show the recipient, current balance and last reminder before sending. Staff can edit the message or cancel. Only “Send reminder” delivers it.

## Payment changes

Recheck the balance before sending. If it changed, keep the draft, explain the difference and ask staff to review the new amount. If paid in full, stop the send and link to the payment.

## Delivery status

While sending, announce progress and prevent repeat submissions. Record confirmed sends with a timestamp and recipient. On a confirmed failure, preserve the draft and offer Retry. If delivery is uncertain, offer “Check status” first to avoid duplicate reminders.
```
