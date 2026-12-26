{
  "_copyright": "Template of the Quopt Studio agent kit, 0BSD: use it for anything, no notice needed.",
  "qs_model": "1.0",
  "id": "because-of-channel",
  "title": "Is the difference between countries caused by the channel?",
  "version": 1,
  "description": "The share of orders not paid in full per country, compared within each channel, and with the same mix of channels in every country.",
  "data": {
    "customers": {
      "title": "Customers",
      "description": "One row per customer. Key: customer_id.",
      "source": "upload:customers.csv",
      "read_only": true
    },
    "orders": {
      "title": "Orders",
      "description": "One row per order. Key: order_id. Many orders to one customer, on customer_id. amount: euro.",
      "source": "upload:orders.csv",
      "read_only": true
    },
    "payments": {
      "title": "Payments",
      "description": "One row per payment. Key: payment_id. Many payments to one order, on order_id. paid: euro.",
      "source": "upload:payments.csv",
      "read_only": true
    }
  },
  "pipeline": {
    "schema_version": "1.0",
    "id": "because-of-channel",
    "title": "Is the difference between countries caused by the channel?",
    "steps": [
      {
        "id": "customers",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "Customers",
        "params": {
          "data": "customers"
        }
      },
      {
        "id": "orders",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "Orders",
        "params": {
          "data": "orders"
        }
      },
      {
        "id": "payments",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "Payments",
        "params": {
          "data": "payments"
        }
      },
      {
        "id": "per_order",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "One row per order: open or not",
        "inputs": {
          "data": "orders.data",
          "data2": "payments.data",
          "data3": "customers.data"
        },
        "params": {
          "aliases": [
            "orders",
            "payments",
            "customers"
          ],
          "query": "WITH p AS (SELECT order_id, sum(paid) AS paid FROM payments GROUP BY order_id) SELECT o.order_id, c.country, c.channel, CASE WHEN o.amount - coalesce(p.paid, 0) > 0.005 THEN 1 ELSE 0 END AS open FROM orders o LEFT JOIN p USING (order_id) LEFT JOIN customers c USING (customer_id)"
        }
      },
      {
        "id": "cells",
        "module": "stats.aggregate",
        "version": "1.0.0",
        "title": "Per country and channel",
        "inputs": {
          "data": "per_order.data"
        },
        "params": {
          "group_by": [
            "country",
            "channel"
          ],
          "aggregates": [
            {
              "fn": "count",
              "name": "orders"
            },
            {
              "fn": "sum",
              "column": "open",
              "name": "open"
            }
          ]
        }
      },
      {
        "id": "mix",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "Share of each channel in all orders",
        "inputs": {
          "data": "cells.data"
        },
        "params": {
          "aliases": [
            "x"
          ],
          "query": "SELECT channel, sum(orders) / (SELECT sum(orders) FROM x) AS share FROM x GROUP BY channel"
        }
      },
      {
        "id": "compared",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "As it is, and with the same mix of channels",
        "inputs": {
          "data": "cells.data",
          "data2": "mix.data"
        },
        "params": {
          "aliases": [
            "x",
            "m"
          ],
          "query": "SELECT x.country, sum(x.orders) AS orders, round(100.0 * sum(x.open) / sum(x.orders), 1) AS as_it_is_pct, round(100.0 * sum(m.share * x.open / x.orders), 1) AS same_mix_pct FROM x JOIN m USING (channel) GROUP BY x.country ORDER BY x.country"
        }
      },
      {
        "id": "within",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "Within each channel",
        "inputs": {
          "data": "cells.data"
        },
        "params": {
          "aliases": [
            "x"
          ],
          "query": "SELECT country || ', ' || channel AS grp, country, channel, orders, round(100.0 * open / orders, 1) AS not_paid_pct FROM x ORDER BY channel, country"
        }
      },
      {
        "id": "chart",
        "module": "viz.chart",
        "version": "1.0.0",
        "title": "Before and after",
        "inputs": {
          "data": "compared.data"
        },
        "params": {
          "x": "country",
          "primary": [
            "as_it_is_pct",
            "same_mix_pct"
          ],
          "type": "column",
          "title": "Orders not paid in full, % of orders",
          "names": [
            {
              "column": "as_it_is_pct",
              "name": "as it is"
            },
            {
              "column": "same_mix_pct",
              "name": "same mix of channels"
            }
          ]
        }
      },
      {
        "id": "chart_within",
        "module": "viz.chart",
        "version": "1.0.0",
        "title": "Within each channel",
        "inputs": {
          "data": "within.data"
        },
        "params": {
          "x": "grp",
          "primary": [
            "not_paid_pct"
          ],
          "type": "column",
          "title": "Orders not paid in full per country and channel, % of orders",
          "names": [
            {
              "column": "not_paid_pct",
              "name": "not paid in full"
            }
          ]
        }
      }
    ]
  },
  "notebook": {
    "cells": [],
    "view": {
      "open": true
    },
    "story": [
      {
        "type": "text",
        "text": "# Is it the channel?\n\nIn Belgium {{compared.as_it_is_pct | country = BE | decimals 1 | unit %}} of the orders are not paid in full, in Germany {{compared.as_it_is_pct | country = DE | decimals 1 | unit %}}. With the same mix of shop and web in every country it would be **{{compared.same_mix_pct | country = BE | decimals 1 | unit %}}** and **{{compared.same_mix_pct | country = DE | decimals 1 | unit %}}**. When the bars hardly change, the channel does not explain the difference."
      },
      {
        "type": "chart",
        "step": "chart"
      },
      {
        "type": "text",
        "text": "## Within each channel\n\nIf the channel were the cause, the countries would be alike within one channel."
      },
      {
        "type": "chart",
        "step": "chart_within"
      },
      {
        "type": "text",
        "text": "The groups are small, so a few orders more or less change these figures. Only the channel is compared here; other causes are not ruled out."
      },
      {
        "type": "calculation"
      }
    ]
  }
}