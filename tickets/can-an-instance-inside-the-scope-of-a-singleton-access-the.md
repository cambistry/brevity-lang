---
created: 2026-12-18
---
# Can an instance inside the scope of a singleton access the singleton public and protected functions?

C = actor {
  @count *Integer = 0
  new = *() -> { 
    @class_count = { @count }
  }
}

Just not sure!
