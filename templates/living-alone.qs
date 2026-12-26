{
  "_copyright": "Template of the Quopt Studio agent kit, 0BSD: use it for anything, no notice needed. The figures of CBS keep their own licence, CC BY 4.0.",
  "qs_model": "1.0",
  "id": "living-alone",
  "title": "Are more people in the Netherlands living alone?",
  "version": 1,
  "description": "One-person households as a share of all households, next to the share of people aged 65 or older, 1950 to 2022.",
  "data": {
    "population": {
      "title": "Population, key figures 1950-2022, CBS (37296ned)",
      "cbs": {
        "table": "37296ned",
        "measures": [
          "1050010_2",
          "1050015",
          "53950_2",
          "21700_2"
        ]
      },
      "source": "https://datasets.cbs.nl/odata/v1/CBS/37296ned/Observations?$filter=(Measure%20eq%20'1050010_2'%20or%20Measure%20eq%20'1050015'%20or%20Measure%20eq%20'53950_2'%20or%20Measure%20eq%20'21700_2')#cbs-odata",
      "read_only": true,
      "licence": "CC BY 4.0",
      "attribution": "Source: CBS",
      "description": "One row per year and figure: households (x 1,000), one-person households (x 1,000), and the shares of people aged 65 to 80 and 80 or older (%)."
    }
  },
  "pipeline": {
    "schema_version": "1.0",
    "id": "living-alone",
    "title": "Are more people in the Netherlands living alone?",
    "steps": [
      {
        "id": "read",
        "module": "io.csv_source",
        "version": "1.0.1",
        "title": "Key figures of the population",
        "params": {
          "data": "population",
          "columns": [
            "Perioden_title",
            "Measure_title",
            "Value"
          ]
        }
      },
      {
        "id": "wide",
        "module": "data.pivot",
        "version": "1.0.0",
        "title": "A column per figure",
        "inputs": {
          "data": "read.data"
        },
        "params": {
          "rows": [
            "Perioden_title"
          ],
          "key": "Measure_title",
          "values": "Value",
          "fn": "first"
        }
      },
      {
        "id": "alone",
        "module": "data.compute",
        "version": "1.0.0",
        "title": "Share living alone",
        "inputs": {
          "data": "wide.data"
        },
        "params": {
          "name": "one_person_pct",
          "expr": "round(100 * `Eenpersoonshuishoudens` / `Totaal huishoudens`, 1)"
        }
      },
      {
        "id": "older",
        "module": "data.compute",
        "version": "1.0.0",
        "title": "Share aged 65 or older",
        "inputs": {
          "data": "alone.data"
        },
        "params": {
          "name": "aged_65_pct",
          "expr": "round(`65 tot 80 jaar` + `80 jaar of ouder`, 1)"
        }
      },
      {
        "id": "result",
        "module": "data.select",
        "version": "1.0.0",
        "title": "Readable names",
        "inputs": {
          "data": "older.data"
        },
        "params": {
          "others": "drop",
          "columns": [
            {
              "column": "Perioden_title",
              "rename": "year"
            },
            {
              "column": "one_person_pct"
            },
            {
              "column": "aged_65_pct"
            }
          ]
        }
      },
      {
        "id": "chart",
        "module": "viz.chart",
        "version": "1.0.0",
        "title": "Over the years",
        "inputs": {
          "data": "result.data"
        },
        "params": {
          "x": "year",
          "primary": [
            "one_person_pct",
            "aged_65_pct"
          ],
          "type": "lines",
          "title": "One-person households (% of households) and people aged 65 or older (% of people)",
          "names": [
            {
              "column": "one_person_pct",
              "name": "one-person households"
            },
            {
              "column": "aged_65_pct",
              "name": "aged 65 or older"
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
        "text": "# Are more people living alone?\n\nYes. In 1950, {{result.one_person_pct | year = 1950 | decimals 1 | unit %}} of the households had one person. In 2022 it was **{{result.one_person_pct | year = 2022 | decimals 1 | unit %}}**."
      },
      {
        "type": "chart",
        "step": "chart"
      },
      {
        "type": "text",
        "text": "## Does ageing explain it?\n\nThe share of people aged 65 or older also grew, from {{result.aged_65_pct | year = 1950 | decimals 1 | unit %}} to {{result.aged_65_pct | year = 2022 | decimals 1 | unit %}}. Two lines that both rise do not show that one causes the other. For that, compare one-person households by age."
      },
      {
        "type": "calculation"
      }
    ]
  }
}