# Panning Specs

EARS requirements for the panning segment. Design: [panning-design.md](panning-design.md).

Status markers: `[x]` implemented with tests, `[ ]` not yet implemented, or implemented but not yet covered by tests, `[D]` deferred.

## Still Owned

- [x] **PAN-OWN-001**: The panning summary shall count a product record as still owned when its `status` is `In Progress`, `Opened`, or `Backlog`.
- [x] **PAN-OWN-002**: The panning summary shall not count a product record whose `status` is `Panned` or `Decluttered`, is missing, or is any value other than `In Progress`, `Opened`, or `Backlog`.

## Panning Summary

- [x] **PAN-UI-001**: While at least one product record is still owned, the panning summary shall show a table with a column headed `Category` followed by a column headed `Owned`.
- [x] **PAN-UI-002**: The panning summary shall show a heading row for each category group in `configs.json → categories` that has at least one category exactly equal to a still-owned product record's `category`, in the groups' configured order, with the group's name and the sum of the counts in that group's category rows.
- [x] **PAN-UI-003**: The panning summary shall show, after a category group's heading row, one row for each category of that group that has at least one still-owned product record, in the group's configured order, with the category name and the number of still-owned product records whose `category` exactly equals that name.
- [x] **PAN-UI-005**: The panning summary shall not show a row for a category in `configs.json → categories` that has no still-owned product record.
- [x] **PAN-UI-006**: The panning summary shall not show a heading row for a category group none of whose categories exactly equals a still-owned product record's `category`.
- [x] **PAN-UI-007**: The panning summary shall show, after the last category group's rows, one row for each distinct text `category` of a still-owned product record that does not exactly equal any category name in `configs.json → categories`, with that name and the number of still-owned product records whose `category` exactly equals it, in alphabetical order by name as `localeCompare` orders them.
- [x] **PAN-UI-008**: If `configs.json` has no `categories` key, then the panning summary shall show no category group rows and shall show every still-owned product record's text `category` as a row of the kind PAN-UI-007 describes.
- [x] **PAN-UI-009**: While at least one still-owned product record has no `category`, or a `category` that is not text, the panning summary shall show, after the rows PAN-UI-007 describes, one row labeled `No category` with the number of such product records.
- [x] **PAN-UI-010**: While at least one product record is still owned, the panning summary shall show as its last row a row labeled `Overall` with the number of still-owned product records.
- [x] **PAN-UI-011**: While no product record is still owned, the panning summary shall show the message "No products still owned." in place of the table.
- [x] **PAN-UI-012**: The panning summary shall indent the category name in each row PAN-UI-003 describes.
- [x] **PAN-UI-013**: The panning summary shall not indent the name in a row PAN-UI-007 or PAN-UI-009 describes.
- [x] **PAN-UI-014**: The panning summary shall show both the label and the count of each category group heading row and of the Overall row in bold.
- [x] **PAN-UI-015**: The panning summary shall show each row's label in the Category column and its count in the Owned column.
