{
  "_copyright": "Template of the Quopt Studio agent kit, 0BSD: use it for anything, no notice needed.",
  "qs_model": "1.0",
  "id": "orders-not-paid",
  "title": "Which orders are not paid in full, per country?",
  "version": 1,
  "description": "Three tables of a made-up shop. Payments are added up per order first, so that an order with two payments is not counted twice.",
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
    "id": "orders-not-paid",
    "title": "Which orders are not paid in full, per country?",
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
        "id": "no_order",
        "module": "data.join",
        "version": "1.0.0",
        "title": "Check: payments without an order",
        "inputs": {
          "left": "payments.data",
          "right": "orders.data"
        },
        "params": {
          "how": "anti",
          "on": [
            "order_id"
          ]
        }
      },
      {
        "id": "per_order",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "Paid and open amount per order",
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
          "query": "WITH p AS (SELECT order_id, sum(paid) AS paid FROM payments GROUP BY order_id) SELECT o.order_id, c.country, o.order_date, o.amount, coalesce(p.paid, 0) AS paid, round(o.amount - coalesce(p.paid, 0), 2) AS open_amount FROM orders o LEFT JOIN p USING (order_id) LEFT JOIN customers c USING (customer_id)"
        }
      },
      {
        "id": "per_country",
        "module": "data.sql",
        "version": "1.0.0",
        "title": "Per country",
        "inputs": {
          "data": "per_order.data"
        },
        "params": {
          "aliases": [
            "x"
          ],
          "query": "SELECT country, count(*) AS orders, sum(CASE WHEN open_amount > 0.005 THEN 1 ELSE 0 END) AS not_paid_in_full, round(100.0 * sum(CASE WHEN open_amount > 0.005 THEN 1 ELSE 0 END) / count(*), 1) AS not_paid_pct, round(sum(open_amount), 2) AS open_amount FROM x GROUP BY country UNION ALL SELECT 'All', count(*), sum(CASE WHEN open_amount > 0.005 THEN 1 ELSE 0 END), round(100.0 * sum(CASE WHEN open_amount > 0.005 THEN 1 ELSE 0 END) / count(*), 1), round(sum(open_amount), 2) FROM x ORDER BY 1"
        }
      },
      {
        "id": "open_orders",
        "module": "data.filter",
        "version": "1.0.1",
        "title": "Orders not paid in full",
        "inputs": {
          "data": "per_order.data"
        },
        "params": {
          "where": [
            {
              "column": "open_amount",
              "op": ">",
              "value": 0.005
            }
          ],
          "columns": []
        }
      },
      {
        "id": "countries",
        "module": "data.filter",
        "version": "1.0.1",
        "title": "Without the total",
        "inputs": {
          "data": "per_country.data"
        },
        "params": {
          "where": [
            {
              "column": "country",
              "op": "!=",
              "value": "All"
            }
          ],
          "columns": []
        }
      },
      {
        "id": "chart",
        "module": "viz.chart",
        "version": "1.0.0",
        "title": "Not paid in full, per country",
        "inputs": {
          "data": "countries.data"
        },
        "params": {
          "x": "country",
          "primary": [
            "not_paid_pct"
          ],
          "type": "column",
          "title": "Orders not paid in full, % of all orders",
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
        "text": "# Which orders are not paid in full?\n\nOf {{per_country.orders | country = All}} orders, **{{per_country.not_paid_in_full | country = All}}** ({{per_country.not_paid_pct | country = All | decimals 1 | unit %}}) are not paid in full. Together {{per_country.open_amount | country = All | decimals 0 | thousands}} euro is still open."
      },
      {
        "type": "chart",
        "step": "chart"
      },
      {
        "type": "text",
        "text": "## What to keep in mind\n\nPayments that name an order that is not in the orders table are left out; see the step *Check: payments without an order*. An order counts as not paid in full when more than half a cent is open."
      },
      {
        "type": "calculation"
      }
    ]
  }
}