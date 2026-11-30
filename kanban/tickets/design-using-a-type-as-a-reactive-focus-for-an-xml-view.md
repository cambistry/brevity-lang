---
created: 2026-11-29
---
# Design: using a type as a reactive focus for an XML view

type Data(items: List[Text], value: Decimal)

view = (data *Data) -> <div>{ over data.items ...}</div>

Or something like that.

Also worth thinking about whether a type itself could BE a view. Maybe.
