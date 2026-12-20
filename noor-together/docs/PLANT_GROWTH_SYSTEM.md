# Growth

Tulips take three days, roses four, lavender five and sunflowers six. Effective age is elapsed days plus one quarter day per credited watering. Each plant receives at most one boost per UTC date. A sprout appears at six effective hours and a young plant at half the bloom duration. Mature flowers persist until picked. Picking increments the harvest counter and starts regrowth at half duration.

The commemorative date is display data. It never advances growth. Add a flower to flowers with its row and duration, allow its name in the Worker schema, register the crop in Portrait and test both sides of the bloom boundary. Longer growth never incurs penalties.

## Phase 3.1

Water participation is tracked per plant and UTC day. Repeated attempts by the same person conflict. The server still credits only one growth boost.
