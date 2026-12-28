"""The notebook's charts. One highlight colour, plain grey for comparisons, values written on the marks."""

import matplotlib.pyplot as plt

INK, QUIET, GRID, MAIN, OTHER, REST = "#14304f", "#55677a", "#dfe7ee", "#1f6fb2", "#c46a00", "#a9b8c6"
plt.rcParams.update({"font.size": 11, "axes.edgecolor": GRID, "text.color": INK, "figure.dpi": 110})


def _frame(title, note, height):
    fig, ax = plt.subplots(figsize=(8.6, height))
    ax.spines[:].set_visible(False)
    ax.tick_params(length=0, labelcolor=INK)
    fig.text(0.01, 0.98, title, fontsize=14, fontweight="bold", va="top")
    fig.text(0.01, 0.98 - 0.32 / height, note, fontsize=10.5, color=QUIET, va="top")
    return fig, ax


def bars(title, note, values, highlight, fmt="{:.0%}", ranges=None):
    """Horizontal bars from zero. `ranges` adds 95% ranges."""
    height = 1.25 + 0.46 * len(values)
    fig, ax = _frame(title, note, height)
    for i, (name, value) in enumerate(values.items()):
        ax.barh(i, value, height=0.56, color=MAIN if name in highlight else REST)
        end = value
        if ranges and name in ranges:
            low, high = ranges[name]
            ax.plot([low, high], [i, i], color=INK, lw=1.6)
            end = max(value, high)
        ax.annotate(fmt.format(value), (end, i), xytext=(7, 0), textcoords="offset points", va="center", fontweight="bold")
    ax.set_yticks(range(len(values)), list(values))
    ax.invert_yaxis()
    ax.set_xticks([])
    ax.set_xlim(0, max(max(values.values()), *(r[1] for r in (ranges or {}).values()), 0) * 1.14)
    ax.axvline(0, color=REST, lw=1)
    fig.tight_layout(rect=(0, 0, 1, 1 - 0.72 / height))
    plt.show()


def gaps(title, note, rows):
    """What really happened against what the model said, one line per group."""
    height = 1.6 + 0.44 * len(rows)
    fig, ax = _frame(title, note, height)
    for i, (name, actual, predicted) in enumerate(rows):
        ax.plot([actual, predicted], [i, i], color=GRID, lw=3, zorder=1)
        ax.scatter(actual, i, s=75, color=OTHER, zorder=3, edgecolor="white", linewidth=1.5, label="Really waited" if i == 0 else None)
        ax.scatter(predicted, i, s=75, color=MAIN, marker="D", zorder=2, edgecolor="white", linewidth=1.5, label="Predicted" if i == 0 else None)
    ax.set_yticks(range(len(rows)), [r[0] for r in rows])
    ax.invert_yaxis()
    ax.xaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
    ax.grid(axis="x", color=GRID, lw=0.8)
    ax.set_axisbelow(True)
    ax.legend(loc="lower right", frameon=False, ncols=2, bbox_to_anchor=(1, 1))
    fig.tight_layout(rect=(0, 0, 1, 1 - 0.62 / height))
    plt.show()
