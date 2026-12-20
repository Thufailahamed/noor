# Isometric coordinates

The salon uses a square 1254-unit canvas. Cell (0,0) begins at the back corner. Increasing x travels down-right and increasing y travels down-left. Positions refer to the rear corner of a footprint.

    u = 627 + 60(x − y)
    v = 605 + 30(x + y)
    x = (v − 605)/60 + (u − 627)/120
    y = (v − 605)/60 − (u − 627)/120

Subtract camera translation, undo zoom around the viewport centre and scale to canvas units first. Use the inverse on displacement relative to the back corner and round once per axis for snapping. Render at footprint centre minus sprite anchor and surface lift. Verify every half-cell round trip in salon.test.ts.
