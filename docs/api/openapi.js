window.OPENAPI_SPEC = {
  "components": {
    "schemas": {
      "HTTPValidationError": {
        "properties": {
          "detail": {
            "items": {
              "$ref": "#/components/schemas/ValidationError"
            },
            "title": "Detail",
            "type": "array"
          }
        },
        "title": "HTTPValidationError",
        "type": "object"
      },
      "HealthResponse": {
        "properties": {
          "dependencies": {
            "anyOf": [
              {
                "additionalProperties": {
                  "type": "string"
                },
                "type": "object"
              },
              {
                "type": "null"
              }
            ],
            "title": "Dependencies"
          },
          "status": {
            "$ref": "#/components/schemas/HealthStatus"
          },
          "version": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "title": "Version"
          }
        },
        "required": [
          "status"
        ],
        "title": "HealthResponse",
        "type": "object"
      },
      "HealthStatus": {
        "enum": [
          "pass",
          "fail",
          "degraded"
        ],
        "title": "HealthStatus",
        "type": "string"
      },
      "ValidationError": {
        "properties": {
          "ctx": {
            "title": "Context",
            "type": "object"
          },
          "input": {
            "title": "Input"
          },
          "loc": {
            "items": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "integer"
                }
              ]
            },
            "title": "Location",
            "type": "array"
          },
          "msg": {
            "title": "Message",
            "type": "string"
          },
          "type": {
            "title": "Error Type",
            "type": "string"
          }
        },
        "required": [
          "loc",
          "msg",
          "type"
        ],
        "title": "ValidationError",
        "type": "object"
      },
      "auth.v1.User": {
        "additionalProperties": false,
        "description": "A person who signs in to the system.",
        "properties": {
          "deletedAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When the user was deleted. Unset unless status is USER_STATUS_DELETED.",
            "title": "deleted_at"
          },
          "email": {
            "description": "Sign-in email address, unique and lower case.",
            "title": "email",
            "type": "string"
          },
          "expiresAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When temporary access ends. Unset for accounts that do not expire.",
            "title": "expires_at"
          },
          "firstName": {
            "description": "Given name.",
            "title": "first_name",
            "type": "string"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "This user.",
            "title": "id"
          },
          "lastLoginAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When the user last signed in. Unset if they never have.",
            "title": "last_login_at"
          },
          "lastName": {
            "description": "Family name.",
            "title": "last_name",
            "type": "string"
          },
          "role": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.UserRole"
              }
            ],
            "description": "What this user may do.",
            "title": "role"
          },
          "status": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.UserStatus"
              }
            ],
            "description": "Whether the account can be used.",
            "title": "status"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the user was created and last changed.",
            "title": "time_status"
          }
        },
        "title": "User",
        "type": "object"
      },
      "auth.v1.UserRole": {
        "description": "What a user may do, from least to most access. Permissions are enforced by the server,\n never by the client.",
        "enum": [
          "USER_ROLE_UNSPECIFIED",
          "USER_ROLE_GUEST",
          "USER_ROLE_STUDENT",
          "USER_ROLE_STAFF",
          "USER_ROLE_ADMIN"
        ],
        "title": "UserRole",
        "type": "string"
      },
      "auth.v1.UserStatus": {
        "description": "Whether a user's account can be used.",
        "enum": [
          "USER_STATUS_UNSPECIFIED",
          "USER_STATUS_ACTIVE",
          "USER_STATUS_SUSPENDED",
          "USER_STATUS_DELETED"
        ],
        "title": "UserStatus",
        "type": "string"
      },
      "brand.v1.Brand": {
        "additionalProperties": false,
        "description": "The organisation's brand: what the apps draw instead of the default themes. One per\n installation; without one the apps draw the defaults. Brands are not checked for contrast;\n only the default themes are.",
        "properties": {
          "dark": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandPalette"
              }
            ],
            "description": "The colours for the dark theme. Set together with light, or neither.",
            "title": "dark"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.BrandId"
              }
            ],
            "description": "This brand.",
            "title": "id"
          },
          "light": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandPalette"
              }
            ],
            "description": "The colours for the light theme. Set together with dark, or neither.",
            "title": "light"
          },
          "logo": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandLogo"
              }
            ],
            "description": "The logo. Unset draws the Armada logo.",
            "title": "logo"
          },
          "name": {
            "description": "The organisation's name, shown in place of the product name. Empty when unset.",
            "title": "name",
            "type": "string"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the brand was created and last changed. A change names updated_at to show which\n version it was made from.",
            "title": "time_status"
          }
        },
        "title": "Brand",
        "type": "object"
      },
      "brand.v1.BrandLogo": {
        "additionalProperties": false,
        "description": "The logo, drawn on the light theme and, without a dark one, on the dark theme too. Each file is\n at most 256 KB; the server removes anything in an SVG that could run or load other files.",
        "properties": {
          "dark": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.Image"
              }
            ],
            "description": "Drawn on dark surfaces. Optional.",
            "title": "dark"
          },
          "light": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.Image"
              }
            ],
            "description": "Drawn on light surfaces, and on dark ones when dark is unset.",
            "title": "light"
          }
        },
        "title": "BrandLogo",
        "type": "object"
      },
      "brand.v1.BrandPalette": {
        "additionalProperties": false,
        "description": "One theme's brand colours, each #rrggbb. Every field is required.",
        "properties": {
          "accent": {
            "description": "Highlighted items.",
            "title": "accent",
            "type": "string"
          },
          "accentForeground": {
            "description": "Text on accent.",
            "title": "accent_foreground",
            "type": "string"
          },
          "background": {
            "description": "The page.",
            "title": "background",
            "type": "string"
          },
          "border": {
            "description": "Borders and input outlines.",
            "title": "border",
            "type": "string"
          },
          "card": {
            "description": "Panels and cards.",
            "title": "card",
            "type": "string"
          },
          "foreground": {
            "description": "Text on every surface.",
            "title": "foreground",
            "type": "string"
          },
          "mutedForeground": {
            "description": "Quieter text.",
            "title": "muted_foreground",
            "type": "string"
          },
          "primary": {
            "description": "Buttons, links and the focus ring.",
            "title": "primary",
            "type": "string"
          },
          "primaryForeground": {
            "description": "Text on primary.",
            "title": "primary_foreground",
            "type": "string"
          },
          "secondary": {
            "description": "Secondary surfaces and buttons.",
            "title": "secondary",
            "type": "string"
          },
          "sidebar": {
            "description": "The navigation sidebar and rail.",
            "title": "sidebar",
            "type": "string"
          }
        },
        "title": "BrandPalette",
        "type": "object"
      },
      "common.v1.Image": {
        "additionalProperties": false,
        "description": "An image file, such as a logo, sent and stored as it is.",
        "properties": {
          "content": {
            "description": "The file's bytes.",
            "format": "byte",
            "title": "content",
            "type": "string"
          },
          "format": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.ImageFormat"
              }
            ],
            "description": "What kind of file content holds.",
            "title": "format"
          }
        },
        "title": "Image",
        "type": "object"
      },
      "common.v1.ImageFormat": {
        "description": "The file types an image may be.",
        "enum": [
          "IMAGE_FORMAT_UNSPECIFIED",
          "IMAGE_FORMAT_SVG",
          "IMAGE_FORMAT_PNG"
        ],
        "title": "ImageFormat",
        "type": "string"
      },
      "common.v1.PageRequest": {
        "additionalProperties": false,
        "description": "Asks for one page of a list. Every List RPC request carries this as its page field.",
        "properties": {
          "pageSize": {
            "description": "How many items to return. The server applies a default when unset and caps large values.",
            "title": "page_size",
            "type": "integer"
          },
          "pageToken": {
            "description": "Where to continue from: the previous response's next_page_token. Empty for the first page.\n Opaque; never parse or build one.",
            "title": "page_token",
            "type": "string"
          }
        },
        "title": "PageRequest",
        "type": "object"
      },
      "common.v1.PageResponse": {
        "additionalProperties": false,
        "description": "Describes the page returned. Every List RPC response carries this as its page field.",
        "properties": {
          "nextPageToken": {
            "description": "Pass as page_token to get the next page. Empty when this is the last page.",
            "title": "next_page_token",
            "type": "string"
          }
        },
        "title": "PageResponse",
        "type": "object"
      },
      "common.v1.TimeStatus": {
        "additionalProperties": false,
        "description": "The base timestamps every entity carries, in UTC. A lifecycle need beyond these, such as\n soft delete, uses a superset message that nests this one.",
        "properties": {
          "createdAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When the entity was created.",
            "title": "created_at"
          },
          "updatedAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When the entity last changed or, for observed state, was last observed.",
            "title": "updated_at"
          }
        },
        "title": "TimeStatus",
        "type": "object"
      },
      "connect-protocol-version": {
        "const": 1,
        "description": "Define the version of the Connect protocol",
        "examples": [
          1
        ],
        "title": "Connect-Protocol-Version",
        "type": "number"
      },
      "connect-timeout-header": {
        "description": "Define the timeout, in ms",
        "examples": [
          1000
        ],
        "title": "Connect-Timeout-Ms",
        "type": "number"
      },
      "connect.error": {
        "additionalProperties": true,
        "description": "Error type returned by Connect: https://connectrpc.com/docs/go/errors/#http-representation",
        "properties": {
          "code": {
            "description": "The status code, which should be an enum value of [google.rpc.Code][google.rpc.Code].",
            "enum": [
              "canceled",
              "unknown",
              "invalid_argument",
              "deadline_exceeded",
              "not_found",
              "already_exists",
              "permission_denied",
              "resource_exhausted",
              "failed_precondition",
              "aborted",
              "out_of_range",
              "unimplemented",
              "internal",
              "unavailable",
              "data_loss",
              "unauthenticated"
            ],
            "examples": [
              "not_found"
            ],
            "type": "string"
          },
          "details": {
            "description": "A list of messages that carry the error details. There is no limit on the number of messages.",
            "items": {
              "$ref": "#/components/schemas/connect.error_details.Any"
            },
            "type": "array"
          },
          "message": {
            "description": "A developer-facing error message, which should be in English. Any user-facing error message should be localized and sent in the [google.rpc.Status.details][google.rpc.Status.details] field, or localized by the client.",
            "type": "string"
          }
        },
        "title": "Connect Error",
        "type": "object"
      },
      "connect.error_details.Any": {
        "additionalProperties": true,
        "description": "Contains an arbitrary serialized message along with a @type that describes the type of the serialized message, with an additional debug field for ConnectRPC error details.",
        "properties": {
          "debug": {
            "additionalProperties": true,
            "description": "Deserialized error detail payload. The 'type' field indicates the schema. This field is for easier debugging and should not be relied upon for application logic.",
            "title": "Debug",
            "type": "object"
          },
          "type": {
            "description": "A URL that acts as a globally unique identifier for the type of the serialized message. For example: `type.googleapis.com/google.rpc.ErrorInfo`.",
            "type": "string"
          },
          "value": {
            "description": "The Protobuf message, serialized as bytes and base64-encoded. The specific message type is identified by the `type` field.",
            "format": "byte",
            "type": "string"
          }
        },
        "type": "object"
      },
      "content_asset.v1.File": {
        "additionalProperties": false,
        "description": "A file held in file storage. Its storage location is server-internal and never sent.",
        "properties": {
          "fileType": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.FileType"
              }
            ],
            "description": "The file's format.",
            "title": "file_type"
          },
          "filename": {
            "description": "The name the uploader gave it. Display only.",
            "title": "filename",
            "type": "string"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.FileId"
              }
            ],
            "description": "This file.",
            "title": "id"
          },
          "sha256": {
            "description": "Lower-case hex SHA-256 of the stored bytes, for integrity checks.",
            "title": "sha256",
            "type": "string"
          },
          "sizeBytes": {
            "description": "Size of the stored bytes.",
            "format": "int64",
            "title": "size_bytes",
            "type": "string"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the file was created and last changed.",
            "title": "time_status"
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user who uploaded it.",
            "title": "user_id"
          }
        },
        "title": "File",
        "type": "object"
      },
      "content_asset.v1.FileType": {
        "description": "The format of a stored file. Names stay vendor-neutral so any printer brand fits.",
        "enum": [
          "FILE_TYPE_UNSPECIFIED",
          "FILE_TYPE_GCODE",
          "FILE_TYPE_CGCODE"
        ],
        "title": "FileType",
        "type": "string"
      },
      "content_asset.v1.FileUploadMetadata": {
        "additionalProperties": false,
        "description": "Upload pair, call 1 of 2: what the client is about to upload. Every domain that accepts\n large files takes this in its own Create<Thing>Upload request, alongside the ID of the\n entity the file belongs to.",
        "properties": {
          "fileType": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.FileType"
              }
            ],
            "description": "The file's format.",
            "title": "file_type"
          },
          "filename": {
            "description": "The file's name on the client. Display only.",
            "title": "filename",
            "type": "string"
          },
          "sha256": {
            "description": "Lower-case hex SHA-256 of those bytes. The server rejects an upload that does not match.",
            "title": "sha256",
            "type": "string"
          },
          "sizeBytes": {
            "description": "Exact size of the bytes that will be sent.",
            "format": "int64",
            "title": "size_bytes",
            "type": "string"
          }
        },
        "title": "FileUploadMetadata",
        "type": "object"
      },
      "content_asset.v1.FileUploadSlot": {
        "additionalProperties": false,
        "description": "Where to send the bytes. Upload pair, call 2 of 2, is an HTTP PUT of the raw file bytes to\n upload_url. The slot expires a server-configured time after the file's\n time_status.updated_at.",
        "properties": {
          "fileId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.FileId"
              }
            ],
            "description": "The file the bytes will become, already linked to its owning entity.",
            "title": "file_id"
          },
          "uploadUrl": {
            "description": "Where to PUT the bytes. Treat it as an opaque, short-lived credential.",
            "title": "upload_url",
            "type": "string"
          }
        },
        "title": "FileUploadSlot",
        "type": "object"
      },
      "fleet.v1.Printer": {
        "additionalProperties": false,
        "description": "A physical printer.",
        "properties": {
          "capabilities": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.PrinterCapabilities"
              }
            ],
            "description": "What it can print. Kept by the application server, so it is known even while the printer\n server cannot reach the printer.",
            "title": "capabilities"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterId"
              }
            ],
            "description": "This printer.",
            "title": "id"
          },
          "model": {
            "description": "The printer's model.",
            "title": "model",
            "type": "string"
          },
          "name": {
            "description": "Display name, stable across restarts.",
            "title": "name",
            "type": "string"
          },
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The job it is running. Unset when idle.",
            "title": "print_job_id"
          },
          "progressPercent": {
            "description": "Progress of the current job, 0 to 100, when the printer reports it.",
            "title": "progress_percent",
            "type": [
              "integer",
              "null"
            ]
          },
          "status": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.PrinterStatus"
              }
            ],
            "description": "Latest observed status.",
            "title": "status"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the printer was added. updated_at is when its status was last observed, which\n clients use to show stale data.",
            "title": "time_status"
          }
        },
        "title": "Printer",
        "type": "object"
      },
      "fleet.v1.PrinterCapabilities": {
        "additionalProperties": false,
        "description": "What a printer can physically print: the facts a slicer needs to slice for it.",
        "properties": {
          "buildVolumeXMm": {
            "description": "Printable width along the X axis, in millimetres.",
            "format": "double",
            "title": "build_volume_x_mm",
            "type": "number"
          },
          "buildVolumeYMm": {
            "description": "Printable depth along the Y axis, in millimetres.",
            "format": "double",
            "title": "build_volume_y_mm",
            "type": "number"
          },
          "buildVolumeZMm": {
            "description": "Printable height along the Z axis, in millimetres.",
            "format": "double",
            "title": "build_volume_z_mm",
            "type": "number"
          },
          "filamentDiameterMm": {
            "description": "Diameter of the filament the printer takes, in millimetres.",
            "format": "double",
            "title": "filament_diameter_mm",
            "type": "number"
          },
          "nozzleDiameterMm": {
            "description": "Diameter of the fitted nozzle, in millimetres.",
            "format": "double",
            "title": "nozzle_diameter_mm",
            "type": "number"
          }
        },
        "title": "PrinterCapabilities",
        "type": "object"
      },
      "fleet.v1.PrinterStatus": {
        "description": "A printer's normalized state. Adapters map each vendor's states onto these.",
        "enum": [
          "PRINTER_STATUS_UNSPECIFIED",
          "PRINTER_STATUS_OFFLINE",
          "PRINTER_STATUS_IDLE",
          "PRINTER_STATUS_PRINTING",
          "PRINTER_STATUS_FINISHED",
          "PRINTER_STATUS_ERROR",
          "PRINTER_STATUS_BUSY",
          "PRINTER_STATUS_PAUSED"
        ],
        "title": "PrinterStatus",
        "type": "string"
      },
      "fleet.v1.PrinterType": {
        "additionalProperties": false,
        "description": "A kind of printer in the fleet: what a student slices for. It names no printer and carries no\n state, so it reveals neither how many printers there are nor whether any is free.",
        "properties": {
          "capabilities": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.PrinterCapabilities"
              }
            ],
            "description": "What printers of this type can print.",
            "title": "capabilities"
          },
          "model": {
            "description": "The printer model, such as a manufacturer's product name.",
            "title": "model",
            "type": "string"
          }
        },
        "title": "PrinterType",
        "type": "object"
      },
      "google.protobuf.Timestamp": {
        "description": "A point in time in RFC 3339 format, with up to nanosecond precision. Output uses UTC (`Z`); input may use an offset from UTC.",
        "examples": [
          "2023-01-15T01:30:15.01Z",
          "2024-12-25T12:00:00Z"
        ],
        "format": "date-time",
        "type": "string"
      },
      "id.v1.AgreementId": {
        "additionalProperties": false,
        "description": "Identifies a legal.v1.Agreement.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "AgreementId",
        "type": "object"
      },
      "id.v1.BrandId": {
        "additionalProperties": false,
        "description": "Identifies a brand.v1.Brand.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "BrandId",
        "type": "object"
      },
      "id.v1.FileId": {
        "additionalProperties": false,
        "description": "Identifies a content_asset.v1.File.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "FileId",
        "type": "object"
      },
      "id.v1.PrintJobId": {
        "additionalProperties": false,
        "description": "Identifies a print_job.v1.PrintJob.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "PrintJobId",
        "type": "object"
      },
      "id.v1.PrinterId": {
        "additionalProperties": false,
        "description": "Identifies a fleet.v1.Printer.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "PrinterId",
        "type": "object"
      },
      "id.v1.PrinterQueueId": {
        "additionalProperties": false,
        "description": "Identifies a queue.v1.PrinterQueue.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "PrinterQueueId",
        "type": "object"
      },
      "id.v1.SliceProfileId": {
        "additionalProperties": false,
        "description": "Identifies a slice profile: the settings a print may be sliced with.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "SliceProfileId",
        "type": "object"
      },
      "id.v1.UserId": {
        "additionalProperties": false,
        "description": "Identifies a user.",
        "properties": {
          "value": {
            "description": "UUID.",
            "title": "value",
            "type": "string"
          }
        },
        "title": "UserId",
        "type": "object"
      },
      "legal.v1.Agreement": {
        "additionalProperties": false,
        "description": "A user's acceptance of one version of a legal document.",
        "properties": {
          "effectiveDate": {
            "description": "The version accepted: the document's effective date, as YYYY-MM-DD.",
            "title": "effective_date",
            "type": "string"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.AgreementId"
              }
            ],
            "description": "This agreement.",
            "title": "id"
          },
          "kind": {
            "allOf": [
              {
                "$ref": "#/components/schemas/legal.v1.LegalDocumentKind"
              }
            ],
            "description": "The document accepted.",
            "title": "kind"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "created_at is when the user accepted.",
            "title": "time_status"
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user who accepted.",
            "title": "user_id"
          }
        },
        "title": "Agreement",
        "type": "object"
      },
      "legal.v1.LegalDocument": {
        "additionalProperties": false,
        "description": "One version of a legal document, as organization.json lists it.",
        "properties": {
          "effectiveDate": {
            "description": "The day this version took effect, as YYYY-MM-DD. A later date asks every user to accept again.",
            "title": "effective_date",
            "type": "string"
          },
          "kind": {
            "allOf": [
              {
                "$ref": "#/components/schemas/legal.v1.LegalDocumentKind"
              }
            ],
            "description": "What the document is.",
            "title": "kind"
          },
          "path": {
            "description": "Where the document's text is, relative to the repository root.",
            "title": "path",
            "type": "string"
          },
          "sha256": {
            "description": "Lower-case hex SHA-256 of the text at path. Builds refuse to run when it does not match.",
            "title": "sha256",
            "type": "string"
          },
          "spdx": {
            "description": "SPDX licence identifier, such as AGPL-3.0-only, when the document is a licence; else empty.",
            "title": "spdx",
            "type": "string"
          },
          "title": {
            "description": "Display title.",
            "title": "title",
            "type": "string"
          }
        },
        "title": "LegalDocument",
        "type": "object"
      },
      "legal.v1.LegalDocumentKind": {
        "description": "What a legal document is. Users accept each kind separately.",
        "enum": [
          "LEGAL_DOCUMENT_KIND_UNSPECIFIED",
          "LEGAL_DOCUMENT_KIND_LICENSE",
          "LEGAL_DOCUMENT_KIND_TERMS_OF_SERVICE",
          "LEGAL_DOCUMENT_KIND_PRIVACY_POLICY",
          "LEGAL_DOCUMENT_KIND_THIRD_PARTY_LICENSE"
        ],
        "title": "LegalDocumentKind",
        "type": "string"
      },
      "print_job.v1.PrintJob": {
        "additionalProperties": false,
        "description": "A request to print one file. It is created first, as a DRAFT, and its file is attached to it.",
        "properties": {
          "fileId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.FileId"
              }
            ],
            "description": "The file to print. Unset until an upload is created for the job.",
            "title": "file_id"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "This job.",
            "title": "id"
          },
          "printerId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterId"
              }
            ],
            "description": "The printer it is assigned to. Unset until assigned.",
            "title": "printer_id"
          },
          "printerQueueId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterQueueId"
              }
            ],
            "description": "The queue the server placed it in on submission. Staff may move it; students never choose it.",
            "title": "printer_queue_id"
          },
          "status": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJobStatus"
              }
            ],
            "description": "Current status.",
            "title": "status"
          },
          "statusReason": {
            "description": "Why the job was rejected, failed or cancelled. Visible to the student.",
            "title": "status_reason",
            "type": [
              "string",
              "null"
            ]
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the job was created and last changed.",
            "title": "time_status"
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user who created it.",
            "title": "user_id"
          },
          "userNotes": {
            "description": "Notes the submitting user wrote.",
            "title": "user_notes",
            "type": "string"
          }
        },
        "title": "PrintJob",
        "type": "object"
      },
      "print_job.v1.PrintJobStatus": {
        "description": "Where a print job is in its life. The server alone decides transitions.",
        "enum": [
          "PRINT_JOB_STATUS_UNSPECIFIED",
          "PRINT_JOB_STATUS_DRAFT",
          "PRINT_JOB_STATUS_SUBMITTED",
          "PRINT_JOB_STATUS_UNDER_REVIEW",
          "PRINT_JOB_STATUS_APPROVED",
          "PRINT_JOB_STATUS_REJECTED",
          "PRINT_JOB_STATUS_ASSIGNED",
          "PRINT_JOB_STATUS_PRINTING",
          "PRINT_JOB_STATUS_FINISHED",
          "PRINT_JOB_STATUS_COMPLETED",
          "PRINT_JOB_STATUS_FAILED",
          "PRINT_JOB_STATUS_CANCELLED",
          "PRINT_JOB_STATUS_IN_PROGRESS",
          "PRINT_JOB_STATUS_NOT_PRINTED"
        ],
        "title": "PrintJobStatus",
        "type": "string"
      },
      "print_preparation.slicing.v1.SettingRange": {
        "additionalProperties": false,
        "description": "The values one adjustable setting may take. With no limits and no choices, any value is allowed.",
        "properties": {
          "choices": {
            "description": "The only values allowed, such as true and false, or an enumeration's names. Empty allows any.",
            "items": {
              "type": "string"
            },
            "title": "choices",
            "type": "array"
          },
          "maximum": {
            "description": "The highest number allowed, when set.",
            "format": "double",
            "title": "maximum",
            "type": [
              "number",
              "null"
            ]
          },
          "minimum": {
            "description": "The lowest number allowed, when set.",
            "format": "double",
            "title": "minimum",
            "type": [
              "number",
              "null"
            ]
          }
        },
        "title": "SettingRange",
        "type": "object"
      },
      "print_preparation.slicing.v1.SliceProfile": {
        "additionalProperties": false,
        "description": "What a print may be sliced with: settings the profile always sets, and the only settings a\n student may change.",
        "properties": {
          "adjustable": {
            "additionalProperties": {
              "allOf": [
                {
                  "$ref": "#/components/schemas/print_preparation.slicing.v1.SettingRange"
                }
              ],
              "title": "value"
            },
            "description": "The engine settings a student may change, each with the values it may take.",
            "title": "adjustable",
            "type": "object"
          },
          "fixed": {
            "additionalProperties": {
              "title": "value",
              "type": "string"
            },
            "description": "Engine settings the profile always sets, which no override can change.",
            "title": "fixed",
            "type": "object"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.SliceProfileId"
              }
            ],
            "description": "This profile.",
            "title": "id"
          },
          "name": {
            "description": "Display name.",
            "title": "name",
            "type": "string"
          }
        },
        "title": "SliceProfile",
        "type": "object"
      },
      "print_preparation.slicing.v1.SliceSettings": {
        "additionalProperties": false,
        "description": "The engine settings for one slice, as the server builds them from a printer type and its slice\n profile. Keys are the engine's own setting names; values are as the engine reads them.",
        "properties": {
          "extruderSettings": {
            "additionalProperties": {
              "title": "value",
              "type": "string"
            },
            "description": "Settings for the extruder, such as its nozzle size and the line widths that follow it.",
            "title": "extruder_settings",
            "type": "object"
          },
          "machineSettings": {
            "additionalProperties": {
              "title": "value",
              "type": "string"
            },
            "description": "Settings for the whole machine, such as its build volume and the profile's fixed values.",
            "title": "machine_settings",
            "type": "object"
          }
        },
        "title": "SliceSettings",
        "type": "object"
      },
      "queue.v1.PrinterQueue": {
        "additionalProperties": false,
        "description": "A line of print jobs waiting for a printer.",
        "properties": {
          "description": {
            "description": "What the queue is for, shown to people choosing one.",
            "title": "description",
            "type": "string"
          },
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterQueueId"
              }
            ],
            "description": "This queue.",
            "title": "id"
          },
          "isActive": {
            "description": "Whether it accepts new jobs.",
            "title": "is_active",
            "type": "boolean"
          },
          "maxJobsPerUser": {
            "description": "How many jobs one person may have in the queue at once. Unset means no limit.",
            "title": "max_jobs_per_user",
            "type": [
              "integer",
              "null"
            ]
          },
          "name": {
            "description": "Display name.",
            "title": "name",
            "type": "string"
          },
          "requiresApproval": {
            "description": "Whether staff must approve a job before it prints.",
            "title": "requires_approval",
            "type": "boolean"
          },
          "timeStatus": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.TimeStatus"
              }
            ],
            "description": "When the queue was created and last changed.",
            "title": "time_status"
          },
          "type": {
            "description": "The kind of queue, such as course or club. Free text, since it differs between institutions.",
            "title": "type",
            "type": "string"
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "Who owns the queue. Unset for a queue the system provides.",
            "title": "user_id"
          }
        },
        "title": "PrinterQueue",
        "type": "object"
      },
      "server.v1.AcceptAgreementRequest": {
        "additionalProperties": false,
        "description": "Accepts one document version.",
        "properties": {
          "effectiveDate": {
            "description": "The version shown to the user. Refused when it is no longer the current one.",
            "title": "effective_date",
            "type": "string"
          },
          "kind": {
            "allOf": [
              {
                "$ref": "#/components/schemas/legal.v1.LegalDocumentKind"
              }
            ],
            "description": "The document accepted.",
            "title": "kind"
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user accepting. TEMP: the web sends its signed-in user's identity provider ID.",
            "title": "user_id"
          }
        },
        "title": "AcceptAgreementRequest",
        "type": "object"
      },
      "server.v1.AcceptAgreementResponse": {
        "additionalProperties": false,
        "description": "The recorded acceptance.",
        "properties": {
          "agreement": {
            "allOf": [
              {
                "$ref": "#/components/schemas/legal.v1.Agreement"
              }
            ],
            "description": "The agreement. Accepting the same version again returns the first one.",
            "title": "agreement"
          }
        },
        "title": "AcceptAgreementResponse",
        "type": "object"
      },
      "server.v1.CreatePrintJobRequest": {
        "additionalProperties": false,
        "description": "Creates a DRAFT job.",
        "properties": {
          "userNotes": {
            "description": "Notes for staff.",
            "title": "user_notes",
            "type": "string"
          }
        },
        "title": "CreatePrintJobRequest",
        "type": "object"
      },
      "server.v1.CreatePrintJobResponse": {
        "additionalProperties": false,
        "description": "The new job.",
        "properties": {
          "printJob": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJob"
              }
            ],
            "description": "The job, in DRAFT with no file yet.",
            "title": "print_job"
          }
        },
        "title": "CreatePrintJobResponse",
        "type": "object"
      },
      "server.v1.CreatePrintJobUploadRequest": {
        "additionalProperties": false,
        "description": "Describes the print file about to be uploaded for a job.",
        "properties": {
          "metadata": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.FileUploadMetadata"
              }
            ],
            "description": "The file to be uploaded.",
            "title": "metadata"
          },
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The DRAFT job the file belongs to.",
            "title": "print_job_id"
          }
        },
        "title": "CreatePrintJobUploadRequest",
        "type": "object"
      },
      "server.v1.CreatePrintJobUploadResponse": {
        "additionalProperties": false,
        "description": "Where to upload the job's print file.",
        "properties": {
          "slot": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.FileUploadSlot"
              }
            ],
            "description": "The upload slot. Its file_id is now the job's file_id.",
            "title": "slot"
          }
        },
        "title": "CreatePrintJobUploadResponse",
        "type": "object"
      },
      "server.v1.CreateUserRequest": {
        "additionalProperties": false,
        "description": "The details of a new user.",
        "properties": {
          "email": {
            "description": "Sign-in email address.",
            "title": "email",
            "type": "string"
          },
          "expiresAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When their access ends. Required for a guest; unset for accounts that do not expire.",
            "title": "expires_at"
          },
          "firstName": {
            "description": "Given name.",
            "title": "first_name",
            "type": "string"
          },
          "lastName": {
            "description": "Family name.",
            "title": "last_name",
            "type": "string"
          },
          "role": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.UserRole"
              }
            ],
            "description": "What the new user may do.",
            "title": "role"
          }
        },
        "title": "CreateUserRequest",
        "type": "object"
      },
      "server.v1.CreateUserResponse": {
        "additionalProperties": false,
        "description": "The user that was created.",
        "properties": {
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.User"
              }
            ],
            "description": "The new user.",
            "title": "user"
          }
        },
        "title": "CreateUserResponse",
        "type": "object"
      },
      "server.v1.DeleteBrandRequest": {
        "additionalProperties": false,
        "description": "Removes the brand.",
        "properties": {
          "expectedUpdatedAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "The time_status.updated_at of the brand being removed. Refused with FAILED_PRECONDITION\n when someone has changed it since.",
            "title": "expected_updated_at"
          }
        },
        "title": "DeleteBrandRequest",
        "type": "object"
      },
      "server.v1.DeleteBrandResponse": {
        "additionalProperties": false,
        "description": "The brand is gone.",
        "title": "DeleteBrandResponse",
        "type": "object"
      },
      "server.v1.DeletePrintJobFileRequest": {
        "additionalProperties": false,
        "description": "Deletes a job's file.",
        "properties": {
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The DRAFT job whose file to delete.",
            "title": "print_job_id"
          }
        },
        "title": "DeletePrintJobFileRequest",
        "type": "object"
      },
      "server.v1.DeletePrintJobFileResponse": {
        "additionalProperties": false,
        "description": "The job after its file was deleted.",
        "properties": {
          "printJob": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJob"
              }
            ],
            "description": "The job, still in DRAFT, with no file.",
            "title": "print_job"
          }
        },
        "title": "DeletePrintJobFileResponse",
        "type": "object"
      },
      "server.v1.GetAgreementRequest": {
        "additionalProperties": false,
        "description": "Gets one agreement.",
        "properties": {
          "agreementId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.AgreementId"
              }
            ],
            "description": "The agreement to get.",
            "title": "agreement_id"
          }
        },
        "title": "GetAgreementRequest",
        "type": "object"
      },
      "server.v1.GetAgreementResponse": {
        "additionalProperties": false,
        "description": "One agreement.",
        "properties": {
          "agreement": {
            "allOf": [
              {
                "$ref": "#/components/schemas/legal.v1.Agreement"
              }
            ],
            "description": "The agreement.",
            "title": "agreement"
          }
        },
        "title": "GetAgreementResponse",
        "type": "object"
      },
      "server.v1.GetBrandRequest": {
        "additionalProperties": false,
        "description": "Asks for the brand.",
        "title": "GetBrandRequest",
        "type": "object"
      },
      "server.v1.GetBrandResponse": {
        "additionalProperties": false,
        "description": "The brand.",
        "properties": {
          "brand": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.Brand"
              }
            ],
            "description": "The brand. Unset when none has been set, and the apps draw the default themes.",
            "title": "brand"
          }
        },
        "title": "GetBrandResponse",
        "type": "object"
      },
      "server.v1.GetFileRequest": {
        "additionalProperties": false,
        "description": "Gets one file.",
        "properties": {
          "fileId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.FileId"
              }
            ],
            "description": "The file to get.",
            "title": "file_id"
          }
        },
        "title": "GetFileRequest",
        "type": "object"
      },
      "server.v1.GetFileResponse": {
        "additionalProperties": false,
        "description": "One file.",
        "properties": {
          "file": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.File"
              }
            ],
            "description": "The file.",
            "title": "file"
          }
        },
        "title": "GetFileResponse",
        "type": "object"
      },
      "server.v1.GetPrintJobRequest": {
        "additionalProperties": false,
        "description": "Gets one print job.",
        "properties": {
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The job to get.",
            "title": "print_job_id"
          }
        },
        "title": "GetPrintJobRequest",
        "type": "object"
      },
      "server.v1.GetPrintJobResponse": {
        "additionalProperties": false,
        "description": "One job and its file.",
        "properties": {
          "file": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.File"
              }
            ],
            "description": "The job's file. Unset while a DRAFT job has no upload.",
            "title": "file"
          },
          "printJob": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJob"
              }
            ],
            "description": "The job.",
            "title": "print_job"
          }
        },
        "title": "GetPrintJobResponse",
        "type": "object"
      },
      "server.v1.GetPrinterQueueRequest": {
        "additionalProperties": false,
        "description": "Gets one queue.",
        "properties": {
          "printerQueueId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterQueueId"
              }
            ],
            "description": "The queue to get.",
            "title": "printer_queue_id"
          }
        },
        "title": "GetPrinterQueueRequest",
        "type": "object"
      },
      "server.v1.GetPrinterQueueResponse": {
        "additionalProperties": false,
        "description": "One queue.",
        "properties": {
          "printerQueue": {
            "allOf": [
              {
                "$ref": "#/components/schemas/queue.v1.PrinterQueue"
              }
            ],
            "description": "The queue.",
            "title": "printer_queue"
          }
        },
        "title": "GetPrinterQueueResponse",
        "type": "object"
      },
      "server.v1.GetPrinterRequest": {
        "additionalProperties": false,
        "description": "Gets one printer.",
        "properties": {
          "printerId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterId"
              }
            ],
            "description": "The printer to get.",
            "title": "printer_id"
          }
        },
        "title": "GetPrinterRequest",
        "type": "object"
      },
      "server.v1.GetPrinterResponse": {
        "additionalProperties": false,
        "description": "One printer.",
        "properties": {
          "printer": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.Printer"
              }
            ],
            "description": "The printer as the printer server reports it.",
            "title": "printer"
          }
        },
        "title": "GetPrinterResponse",
        "type": "object"
      },
      "server.v1.GetSliceProfileRequest": {
        "additionalProperties": false,
        "description": "Asks for one slice profile.",
        "properties": {
          "sliceProfileId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.SliceProfileId"
              }
            ],
            "description": "The profile.",
            "title": "slice_profile_id"
          }
        },
        "title": "GetSliceProfileRequest",
        "type": "object"
      },
      "server.v1.GetSliceProfileResponse": {
        "additionalProperties": false,
        "description": "The slice profile asked for.",
        "properties": {
          "sliceProfile": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_preparation.slicing.v1.SliceProfile"
              }
            ],
            "description": "The profile.",
            "title": "slice_profile"
          }
        },
        "title": "GetSliceProfileResponse",
        "type": "object"
      },
      "server.v1.GetSliceSettingsRequest": {
        "additionalProperties": false,
        "description": "The printer type to slice for, and the settings the student wants to change.",
        "properties": {
          "overrides": {
            "additionalProperties": {
              "title": "value",
              "type": "string"
            },
            "description": "Engine setting names and the values asked for. Only the profile's adjustable settings may\n appear, within their ranges.",
            "title": "overrides",
            "type": "object"
          },
          "printerType": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.PrinterType"
              }
            ],
            "description": "One of the types ListPrinterTypes returns. Its capabilities are checked against the fleet.",
            "title": "printer_type"
          }
        },
        "title": "GetSliceSettingsRequest",
        "type": "object"
      },
      "server.v1.GetSliceSettingsResponse": {
        "additionalProperties": false,
        "description": "The settings to slice with.",
        "properties": {
          "sliceSettings": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_preparation.slicing.v1.SliceSettings"
              }
            ],
            "description": "Machine and extruder settings for the engine.",
            "title": "slice_settings"
          }
        },
        "title": "GetSliceSettingsResponse",
        "type": "object"
      },
      "server.v1.GetUserRequest": {
        "anyOf": [
          {
            "properties": {
              "identityProviderRef": {
                "description": "The identity provider's subject for the user: the `sub` claim of their access token.",
                "title": "identity_provider_ref",
                "type": "string"
              }
            },
            "title": "identity_provider_ref",
            "type": "object"
          },
          {
            "properties": {
              "userId": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/id.v1.UserId"
                  }
                ],
                "description": "The user's ID.",
                "title": "user_id"
              }
            },
            "title": "user_id",
            "type": "object"
          }
        ],
        "description": "Asks for one user.",
        "not": {
          "allOf": [
            {
              "anyOf": [
                {
                  "required": [
                    "identityProviderRef"
                  ]
                },
                {
                  "required": [
                    "userId"
                  ]
                }
              ]
            },
            {
              "not": {
                "oneOf": [
                  {
                    "required": [
                      "identityProviderRef"
                    ]
                  },
                  {
                    "required": [
                      "userId"
                    ]
                  }
                ]
              }
            }
          ]
        },
        "title": "GetUserRequest",
        "type": "object",
        "unevaluatedProperties": false
      },
      "server.v1.GetUserResponse": {
        "additionalProperties": false,
        "description": "The requested user.",
        "properties": {
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.User"
              }
            ],
            "description": "The user.",
            "title": "user"
          }
        },
        "title": "GetUserResponse",
        "type": "object"
      },
      "server.v1.HealthCheckRequest": {
        "additionalProperties": false,
        "description": "Asks how healthy the server is.",
        "properties": {
          "checkDependencies": {
            "description": "Probe dependencies such as the database. Slower than a plain liveness check.",
            "title": "check_dependencies",
            "type": "boolean"
          },
          "full": {
            "description": "Include the version, and dependency results when they are checked.",
            "title": "full",
            "type": "boolean"
          }
        },
        "title": "HealthCheckRequest",
        "type": "object"
      },
      "server.v1.HealthCheckResponse": {
        "additionalProperties": false,
        "description": "The server's health.",
        "properties": {
          "dependencies": {
            "additionalProperties": {
              "title": "value",
              "type": "string"
            },
            "description": "Populated only when the request asks for both a full report and dependency checks.",
            "title": "dependencies",
            "type": "object"
          },
          "status": {
            "allOf": [
              {
                "$ref": "#/components/schemas/server.v1.HealthCheckResponse.Status"
              }
            ],
            "description": "Overall health.",
            "title": "status"
          },
          "version": {
            "description": "Set only when the request asks for a full report.",
            "title": "version",
            "type": [
              "string",
              "null"
            ]
          }
        },
        "title": "HealthCheckResponse",
        "type": "object"
      },
      "server.v1.HealthCheckResponse.Status": {
        "description": "Overall health.",
        "enum": [
          "STATUS_UNSPECIFIED",
          "STATUS_PASS",
          "STATUS_FAIL",
          "STATUS_DEGRADED"
        ],
        "title": "Status",
        "type": "string"
      },
      "server.v1.ListFilesRequest": {
        "additionalProperties": false,
        "description": "Gets several files.",
        "properties": {
          "fileIds": {
            "description": "The files to get.",
            "items": {
              "$ref": "#/components/schemas/id.v1.FileId"
            },
            "title": "file_ids",
            "type": "array"
          }
        },
        "title": "ListFilesRequest",
        "type": "object"
      },
      "server.v1.ListFilesResponse": {
        "additionalProperties": false,
        "description": "The files that were found.",
        "properties": {
          "files": {
            "description": "The files. An unknown ID is left out.",
            "items": {
              "$ref": "#/components/schemas/content_asset.v1.File"
            },
            "title": "files",
            "type": "array"
          }
        },
        "title": "ListFilesResponse",
        "type": "object"
      },
      "server.v1.ListLegalDocumentsRequest": {
        "additionalProperties": false,
        "description": "Asks for the current legal documents.",
        "title": "ListLegalDocumentsRequest",
        "type": "object"
      },
      "server.v1.ListLegalDocumentsResponse": {
        "additionalProperties": false,
        "description": "The current legal documents.",
        "properties": {
          "legalDocuments": {
            "description": "One per kind, at its current version.",
            "items": {
              "$ref": "#/components/schemas/legal.v1.LegalDocument"
            },
            "title": "legal_documents",
            "type": "array"
          }
        },
        "title": "ListLegalDocumentsResponse",
        "type": "object"
      },
      "server.v1.ListOutstandingLegalDocumentsRequest": {
        "additionalProperties": false,
        "description": "Asks which current documents a user still has to accept.",
        "properties": {
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user. TEMP: the web sends its signed-in user's identity provider ID.",
            "title": "user_id"
          }
        },
        "title": "ListOutstandingLegalDocumentsRequest",
        "type": "object"
      },
      "server.v1.ListOutstandingLegalDocumentsResponse": {
        "additionalProperties": false,
        "description": "The documents a user still has to accept.",
        "properties": {
          "legalDocuments": {
            "description": "Empty when the user has accepted every current document that asks for acceptance.",
            "items": {
              "$ref": "#/components/schemas/legal.v1.LegalDocument"
            },
            "title": "legal_documents",
            "type": "array"
          }
        },
        "title": "ListOutstandingLegalDocumentsResponse",
        "type": "object"
      },
      "server.v1.ListPrintJobsRequest": {
        "additionalProperties": false,
        "description": "Lists print jobs.",
        "properties": {
          "ownOnly": {
            "description": "Return only the caller's own jobs, as a student sees them, whatever the caller's role.",
            "title": "own_only",
            "type": "boolean"
          },
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageRequest"
              }
            ],
            "description": "Which page to return.",
            "title": "page"
          },
          "statuses": {
            "description": "Only jobs whose status, as the caller sees it, is one of these. Empty returns every status.",
            "items": {
              "$ref": "#/components/schemas/print_job.v1.PrintJobStatus"
            },
            "title": "statuses",
            "type": "array"
          }
        },
        "title": "ListPrintJobsRequest",
        "type": "object"
      },
      "server.v1.ListPrintJobsResponse": {
        "additionalProperties": false,
        "description": "One page of jobs and their files.",
        "properties": {
          "files": {
            "description": "The files the jobs refer to, matched by file_id.",
            "items": {
              "$ref": "#/components/schemas/content_asset.v1.File"
            },
            "title": "files",
            "type": "array"
          },
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageResponse"
              }
            ],
            "description": "How to get the next page.",
            "title": "page"
          },
          "printJobs": {
            "description": "The jobs.",
            "items": {
              "$ref": "#/components/schemas/print_job.v1.PrintJob"
            },
            "title": "print_jobs",
            "type": "array"
          }
        },
        "title": "ListPrintJobsResponse",
        "type": "object"
      },
      "server.v1.ListPrinterQueuesRequest": {
        "additionalProperties": false,
        "description": "Lists queues.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageRequest"
              }
            ],
            "description": "Which page to return.",
            "title": "page"
          }
        },
        "title": "ListPrinterQueuesRequest",
        "type": "object"
      },
      "server.v1.ListPrinterQueuesResponse": {
        "additionalProperties": false,
        "description": "The queues returned for the requested page, and the token for the page after it.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageResponse"
              }
            ],
            "description": "How to get the next page.",
            "title": "page"
          },
          "printerQueues": {
            "description": "The queues.",
            "items": {
              "$ref": "#/components/schemas/queue.v1.PrinterQueue"
            },
            "title": "printer_queues",
            "type": "array"
          }
        },
        "title": "ListPrinterQueuesResponse",
        "type": "object"
      },
      "server.v1.ListPrinterTypesRequest": {
        "additionalProperties": false,
        "description": "Lists the printer types.",
        "title": "ListPrinterTypesRequest",
        "type": "object"
      },
      "server.v1.ListPrinterTypesResponse": {
        "additionalProperties": false,
        "description": "Every printer type, sorted by model.",
        "properties": {
          "printerTypes": {
            "description": "The types.",
            "items": {
              "$ref": "#/components/schemas/fleet.v1.PrinterType"
            },
            "title": "printer_types",
            "type": "array"
          }
        },
        "title": "ListPrinterTypesResponse",
        "type": "object"
      },
      "server.v1.ListPrintersRequest": {
        "additionalProperties": false,
        "description": "Lists printers.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageRequest"
              }
            ],
            "description": "Which page to return.",
            "title": "page"
          }
        },
        "title": "ListPrintersRequest",
        "type": "object"
      },
      "server.v1.ListPrintersResponse": {
        "additionalProperties": false,
        "description": "One page of printers.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageResponse"
              }
            ],
            "description": "How to get the next page.",
            "title": "page"
          },
          "printers": {
            "description": "The printers.",
            "items": {
              "$ref": "#/components/schemas/fleet.v1.Printer"
            },
            "title": "printers",
            "type": "array"
          }
        },
        "title": "ListPrintersResponse",
        "type": "object"
      },
      "server.v1.ListUsersRequest": {
        "additionalProperties": false,
        "description": "Asks for a page of users.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageRequest"
              }
            ],
            "description": "Which page to return.",
            "title": "page"
          }
        },
        "title": "ListUsersRequest",
        "type": "object"
      },
      "server.v1.ListUsersResponse": {
        "additionalProperties": false,
        "description": "One page of users.",
        "properties": {
          "page": {
            "allOf": [
              {
                "$ref": "#/components/schemas/common.v1.PageResponse"
              }
            ],
            "description": "How to fetch the next page.",
            "title": "page"
          },
          "users": {
            "description": "The users on this page.",
            "items": {
              "$ref": "#/components/schemas/auth.v1.User"
            },
            "title": "users",
            "type": "array"
          }
        },
        "title": "ListUsersResponse",
        "type": "object"
      },
      "server.v1.SubmitPrintJobRequest": {
        "additionalProperties": false,
        "description": "Submits a DRAFT job.",
        "properties": {
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The job to submit. Its file must have finished uploading.",
            "title": "print_job_id"
          }
        },
        "title": "SubmitPrintJobRequest",
        "type": "object"
      },
      "server.v1.SubmitPrintJobResponse": {
        "additionalProperties": false,
        "description": "The submitted job.",
        "properties": {
          "file": {
            "allOf": [
              {
                "$ref": "#/components/schemas/content_asset.v1.File"
              }
            ],
            "description": "The job's file.",
            "title": "file"
          },
          "printJob": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJob"
              }
            ],
            "description": "The job, now SUBMITTED.",
            "title": "print_job"
          }
        },
        "title": "SubmitPrintJobResponse",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest": {
        "anyOf": [
          {
            "properties": {
              "approve": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.Approve"
                  }
                ],
                "description": "Approve.",
                "title": "approve"
              }
            },
            "title": "approve",
            "type": "object"
          },
          {
            "properties": {
              "assign": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.Assign"
                  }
                ],
                "description": "Assign to a printer.",
                "title": "assign"
              }
            },
            "title": "assign",
            "type": "object"
          },
          {
            "properties": {
              "complete": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.Complete"
                  }
                ],
                "description": "Confirm the finished print.",
                "title": "complete"
              }
            },
            "title": "complete",
            "type": "object"
          },
          {
            "properties": {
              "fail": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.Fail"
                  }
                ],
                "description": "Mark the print failed with a reason.",
                "title": "fail"
              }
            },
            "title": "fail",
            "type": "object"
          },
          {
            "properties": {
              "moveToQueue": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.MoveToQueue"
                  }
                ],
                "description": "Move to another queue.",
                "title": "move_to_queue"
              }
            },
            "title": "move_to_queue",
            "type": "object"
          },
          {
            "properties": {
              "reject": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.Reject"
                  }
                ],
                "description": "Reject with a reason.",
                "title": "reject"
              }
            },
            "title": "reject",
            "type": "object"
          },
          {
            "properties": {
              "startReview": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest.StartReview"
                  }
                ],
                "description": "Start reviewing.",
                "title": "start_review"
              }
            },
            "title": "start_review",
            "type": "object"
          }
        ],
        "description": "Changes a job's status through one staff action.",
        "not": {
          "allOf": [
            {
              "anyOf": [
                {
                  "required": [
                    "approve"
                  ]
                },
                {
                  "required": [
                    "assign"
                  ]
                },
                {
                  "required": [
                    "complete"
                  ]
                },
                {
                  "required": [
                    "fail"
                  ]
                },
                {
                  "required": [
                    "moveToQueue"
                  ]
                },
                {
                  "required": [
                    "reject"
                  ]
                },
                {
                  "required": [
                    "startReview"
                  ]
                }
              ]
            },
            {
              "not": {
                "oneOf": [
                  {
                    "required": [
                      "approve"
                    ]
                  },
                  {
                    "required": [
                      "assign"
                    ]
                  },
                  {
                    "required": [
                      "complete"
                    ]
                  },
                  {
                    "required": [
                      "fail"
                    ]
                  },
                  {
                    "required": [
                      "moveToQueue"
                    ]
                  },
                  {
                    "required": [
                      "reject"
                    ]
                  },
                  {
                    "required": [
                      "startReview"
                    ]
                  }
                ]
              }
            }
          ]
        },
        "properties": {
          "printJobId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrintJobId"
              }
            ],
            "description": "The job to change.",
            "title": "print_job_id"
          }
        },
        "title": "TransitionPrintJobRequest",
        "type": "object",
        "unevaluatedProperties": false
      },
      "server.v1.TransitionPrintJobRequest.Approve": {
        "additionalProperties": false,
        "description": "Approves a job UNDER_REVIEW, moving it to APPROVED.",
        "title": "Approve",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.Assign": {
        "additionalProperties": false,
        "description": "Dispatches an APPROVED job to an idle printer, moving it to ASSIGNED. The server moves it\n to PRINTING once the printer reports the print started.",
        "properties": {
          "printerId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterId"
              }
            ],
            "description": "The printer to print it on.",
            "title": "printer_id"
          }
        },
        "title": "Assign",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.Complete": {
        "additionalProperties": false,
        "description": "Staff checked the print of a FINISHED job and accept it, moving it to COMPLETED.",
        "title": "Complete",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.Fail": {
        "additionalProperties": false,
        "description": "Staff mark an ASSIGNED, PRINTING or FINISHED job's print failed, moving it to FAILED. The\n printer is left as it is; an operator readies it separately.",
        "properties": {
          "reason": {
            "description": "Why, shown to the student. Required.",
            "title": "reason",
            "type": "string"
          }
        },
        "title": "Fail",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.MoveToQueue": {
        "additionalProperties": false,
        "description": "Moves a job that is not yet assigned to another queue.",
        "properties": {
          "printerQueueId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterQueueId"
              }
            ],
            "description": "The queue to move it to.",
            "title": "printer_queue_id"
          }
        },
        "title": "MoveToQueue",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.Reject": {
        "additionalProperties": false,
        "description": "Rejects a job UNDER_REVIEW, moving it to REJECTED.",
        "properties": {
          "reason": {
            "description": "Why, shown to the student. Required.",
            "title": "reason",
            "type": "string"
          }
        },
        "title": "Reject",
        "type": "object"
      },
      "server.v1.TransitionPrintJobRequest.StartReview": {
        "additionalProperties": false,
        "description": "Opens a SUBMITTED job for review, moving it to UNDER_REVIEW.",
        "title": "StartReview",
        "type": "object"
      },
      "server.v1.TransitionPrintJobResponse": {
        "additionalProperties": false,
        "description": "The job after the change.",
        "properties": {
          "printJob": {
            "allOf": [
              {
                "$ref": "#/components/schemas/print_job.v1.PrintJob"
              }
            ],
            "description": "The job with its new status.",
            "title": "print_job"
          }
        },
        "title": "TransitionPrintJobResponse",
        "type": "object"
      },
      "server.v1.TransitionPrinterRequest": {
        "anyOf": [
          {
            "properties": {
              "ready": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionPrinterRequest.Ready"
                  }
                ],
                "description": "Mark ready for the next job.",
                "title": "ready"
              }
            },
            "title": "ready",
            "type": "object"
          }
        ],
        "description": "Changes a printer's state through one operator action.",
        "properties": {
          "printerId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.PrinterId"
              }
            ],
            "description": "The printer to change.",
            "title": "printer_id"
          }
        },
        "title": "TransitionPrinterRequest",
        "type": "object",
        "unevaluatedProperties": false
      },
      "server.v1.TransitionPrinterRequest.Ready": {
        "additionalProperties": false,
        "description": "The operator cleared a FINISHED or ERROR printer, so it is IDLE and ready for its next job.",
        "title": "Ready",
        "type": "object"
      },
      "server.v1.TransitionPrinterResponse": {
        "additionalProperties": false,
        "description": "The printer after the change.",
        "properties": {
          "printer": {
            "allOf": [
              {
                "$ref": "#/components/schemas/fleet.v1.Printer"
              }
            ],
            "description": "The printer as the printer server reports it.",
            "title": "printer"
          }
        },
        "title": "TransitionPrinterResponse",
        "type": "object"
      },
      "server.v1.TransitionUserRoleRequest": {
        "anyOf": [
          {
            "properties": {
              "makeAdmin": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserRoleRequest.MakeAdmin"
                  }
                ],
                "description": "Make an admin.",
                "title": "make_admin"
              }
            },
            "title": "make_admin",
            "type": "object"
          },
          {
            "properties": {
              "makeGuest": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserRoleRequest.MakeGuest"
                  }
                ],
                "description": "Make a guest until a set time.",
                "title": "make_guest"
              }
            },
            "title": "make_guest",
            "type": "object"
          },
          {
            "properties": {
              "makeStaff": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserRoleRequest.MakeStaff"
                  }
                ],
                "description": "Make staff.",
                "title": "make_staff"
              }
            },
            "title": "make_staff",
            "type": "object"
          },
          {
            "properties": {
              "makeStudent": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserRoleRequest.MakeStudent"
                  }
                ],
                "description": "Make a student.",
                "title": "make_student"
              }
            },
            "title": "make_student",
            "type": "object"
          }
        ],
        "description": "Changes a user's role through one action.",
        "not": {
          "allOf": [
            {
              "anyOf": [
                {
                  "required": [
                    "makeAdmin"
                  ]
                },
                {
                  "required": [
                    "makeGuest"
                  ]
                },
                {
                  "required": [
                    "makeStaff"
                  ]
                },
                {
                  "required": [
                    "makeStudent"
                  ]
                }
              ]
            },
            {
              "not": {
                "oneOf": [
                  {
                    "required": [
                      "makeAdmin"
                    ]
                  },
                  {
                    "required": [
                      "makeGuest"
                    ]
                  },
                  {
                    "required": [
                      "makeStaff"
                    ]
                  },
                  {
                    "required": [
                      "makeStudent"
                    ]
                  }
                ]
              }
            }
          ]
        },
        "properties": {
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user to change.",
            "title": "user_id"
          }
        },
        "title": "TransitionUserRoleRequest",
        "type": "object",
        "unevaluatedProperties": false
      },
      "server.v1.TransitionUserRoleRequest.MakeAdmin": {
        "additionalProperties": false,
        "description": "Makes the user an admin.",
        "title": "MakeAdmin",
        "type": "object"
      },
      "server.v1.TransitionUserRoleRequest.MakeGuest": {
        "additionalProperties": false,
        "description": "Makes the user a guest, whose access ends at a set time.",
        "properties": {
          "expiresAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "When their access ends. Required.",
            "title": "expires_at"
          }
        },
        "title": "MakeGuest",
        "type": "object"
      },
      "server.v1.TransitionUserRoleRequest.MakeStaff": {
        "additionalProperties": false,
        "description": "Makes the user a member of staff.",
        "title": "MakeStaff",
        "type": "object"
      },
      "server.v1.TransitionUserRoleRequest.MakeStudent": {
        "additionalProperties": false,
        "description": "Makes the user a student.",
        "title": "MakeStudent",
        "type": "object"
      },
      "server.v1.TransitionUserRoleResponse": {
        "additionalProperties": false,
        "description": "The user after the change.",
        "properties": {
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.User"
              }
            ],
            "description": "The updated user.",
            "title": "user"
          }
        },
        "title": "TransitionUserRoleResponse",
        "type": "object"
      },
      "server.v1.TransitionUserStatusRequest": {
        "anyOf": [
          {
            "properties": {
              "delete": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserStatusRequest.Delete"
                  }
                ],
                "description": "Delete.",
                "title": "delete"
              }
            },
            "title": "delete",
            "type": "object"
          },
          {
            "properties": {
              "reactivate": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserStatusRequest.Reactivate"
                  }
                ],
                "description": "Reactivate.",
                "title": "reactivate"
              }
            },
            "title": "reactivate",
            "type": "object"
          },
          {
            "properties": {
              "suspend": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/server.v1.TransitionUserStatusRequest.Suspend"
                  }
                ],
                "description": "Suspend.",
                "title": "suspend"
              }
            },
            "title": "suspend",
            "type": "object"
          }
        ],
        "description": "Changes a user's status through one action.",
        "not": {
          "allOf": [
            {
              "anyOf": [
                {
                  "required": [
                    "delete"
                  ]
                },
                {
                  "required": [
                    "reactivate"
                  ]
                },
                {
                  "required": [
                    "suspend"
                  ]
                }
              ]
            },
            {
              "not": {
                "oneOf": [
                  {
                    "required": [
                      "delete"
                    ]
                  },
                  {
                    "required": [
                      "reactivate"
                    ]
                  },
                  {
                    "required": [
                      "suspend"
                    ]
                  }
                ]
              }
            }
          ]
        },
        "properties": {
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user to change.",
            "title": "user_id"
          }
        },
        "title": "TransitionUserStatusRequest",
        "type": "object",
        "unevaluatedProperties": false
      },
      "server.v1.TransitionUserStatusRequest.Delete": {
        "additionalProperties": false,
        "description": "Soft deletes an ACTIVE or SUSPENDED user, moving them to DELETED and setting deleted_at.",
        "title": "Delete",
        "type": "object"
      },
      "server.v1.TransitionUserStatusRequest.Reactivate": {
        "additionalProperties": false,
        "description": "Lets a SUSPENDED or DELETED user sign in again, moving them to ACTIVE.",
        "title": "Reactivate",
        "type": "object"
      },
      "server.v1.TransitionUserStatusRequest.Suspend": {
        "additionalProperties": false,
        "description": "Blocks an ACTIVE user from signing in, moving them to SUSPENDED.",
        "title": "Suspend",
        "type": "object"
      },
      "server.v1.TransitionUserStatusResponse": {
        "additionalProperties": false,
        "description": "The user after the change.",
        "properties": {
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.User"
              }
            ],
            "description": "The updated user.",
            "title": "user"
          }
        },
        "title": "TransitionUserStatusResponse",
        "type": "object"
      },
      "server.v1.UpdateBrandRequest": {
        "additionalProperties": false,
        "description": "The whole brand to store. An unset logo or palette clears it.",
        "properties": {
          "dark": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandPalette"
              }
            ],
            "description": "Dark colours; set together with light.",
            "title": "dark"
          },
          "expectedUpdatedAt": {
            "allOf": [
              {
                "$ref": "#/components/schemas/google.protobuf.Timestamp"
              }
            ],
            "description": "The time_status.updated_at of the brand this change was made from, or unset when there\n was none. Refused with FAILED_PRECONDITION when someone has changed it since.",
            "title": "expected_updated_at"
          },
          "light": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandPalette"
              }
            ],
            "description": "Light colours; set together with dark.",
            "title": "light"
          },
          "logo": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.BrandLogo"
              }
            ],
            "description": "The logo. Refused with INVALID_ARGUMENT when unsafe, too large or not the format it claims.",
            "title": "logo"
          },
          "name": {
            "description": "The organisation's name, or empty.",
            "title": "name",
            "type": "string"
          }
        },
        "title": "UpdateBrandRequest",
        "type": "object"
      },
      "server.v1.UpdateBrandResponse": {
        "additionalProperties": false,
        "description": "The stored brand.",
        "properties": {
          "brand": {
            "allOf": [
              {
                "$ref": "#/components/schemas/brand.v1.Brand"
              }
            ],
            "description": "The brand as saved.",
            "title": "brand"
          }
        },
        "title": "UpdateBrandResponse",
        "type": "object"
      },
      "server.v1.UpdateUserRequest": {
        "additionalProperties": false,
        "description": "The changes to make to a user. Only the fields that are set are changed.",
        "properties": {
          "firstName": {
            "description": "New given name. Unset leaves it unchanged.",
            "title": "first_name",
            "type": [
              "string",
              "null"
            ]
          },
          "lastName": {
            "description": "New family name. Unset leaves it unchanged.",
            "title": "last_name",
            "type": [
              "string",
              "null"
            ]
          },
          "userId": {
            "allOf": [
              {
                "$ref": "#/components/schemas/id.v1.UserId"
              }
            ],
            "description": "The user to change.",
            "title": "user_id"
          }
        },
        "title": "UpdateUserRequest",
        "type": "object"
      },
      "server.v1.UpdateUserResponse": {
        "additionalProperties": false,
        "description": "The user after the change.",
        "properties": {
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/auth.v1.User"
              }
            ],
            "description": "The updated user.",
            "title": "user"
          }
        },
        "title": "UpdateUserResponse",
        "type": "object"
      }
    }
  },
  "info": {
    "title": "Armada - Printer Fleet Management",
    "version": "0.1.6"
  },
  "openapi": "3.1.0",
  "paths": {
    "/api/brand.css": {
      "get": {
        "description": "The brand as CSS variables, linked by the web app before its first paint and cached\nby the desktop. Empty when no brand is active.",
        "operationId": "brand_stylesheet_api_brand_css_get",
        "responses": {
          "200": {
            "content": {
              "text/css": {}
            },
            "description": "The brand"
          },
          "304": {
            "description": "Unchanged since the ETag sent"
          },
          "503": {
            "description": "The database is unavailable"
          }
        },
        "summary": "Brand Stylesheet",
        "tags": [
          "Brand"
        ]
      }
    },
    "/api/brand/logo/{theme}": {
      "get": {
        "description": "The brand's logo for one theme, which the stylesheet links. Without a dark logo, the\ndark theme gets the light one.",
        "operationId": "brand_logo_api_brand_logo__theme__get",
        "parameters": [
          {
            "in": "path",
            "name": "theme",
            "required": true,
            "schema": {
              "enum": [
                "light",
                "dark"
              ],
              "title": "Theme",
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "content": {
              "image/png": {},
              "image/svg+xml": {}
            },
            "description": "The logo, SVG or PNG"
          },
          "304": {
            "description": "Unchanged since the ETag sent"
          },
          "404": {
            "description": "No brand, or a brand without a logo"
          },
          "422": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HTTPValidationError"
                }
              }
            },
            "description": "Validation Error"
          },
          "503": {
            "description": "The database is unavailable"
          }
        },
        "summary": "Brand Logo",
        "tags": [
          "Brand"
        ]
      }
    },
    "/api/files/{file_id}": {
      "get": {
        "operationId": "download_file_api_files__file_id__get",
        "parameters": [
          {
            "in": "path",
            "name": "file_id",
            "required": true,
            "schema": {
              "format": "uuid",
              "title": "File Id",
              "type": "string"
            }
          }
        ],
        "responses": {
          "200": {
            "content": {
              "application/octet-stream": {}
            },
            "description": "Successful Response"
          },
          "404": {
            "description": "No such file, or its bytes are missing"
          },
          "422": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HTTPValidationError"
                }
              }
            },
            "description": "Validation Error"
          },
          "503": {
            "description": "File storage is unavailable"
          }
        },
        "summary": "Download File",
        "tags": [
          "Files"
        ]
      }
    },
    "/api/health_check": {
      "get": {
        "operationId": "health_api_health_check_get",
        "parameters": [
          {
            "in": "query",
            "name": "full",
            "required": false,
            "schema": {
              "default": false,
              "title": "Full",
              "type": "boolean"
            }
          },
          {
            "in": "query",
            "name": "check_dependencies",
            "required": false,
            "schema": {
              "default": false,
              "title": "Check Dependencies",
              "type": "boolean"
            }
          }
        ],
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HealthResponse"
                }
              }
            },
            "description": "Service is healthy or degraded"
          },
          "422": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HTTPValidationError"
                }
              }
            },
            "description": "Validation Error"
          },
          "503": {
            "description": "Service is unhealthy"
          }
        },
        "summary": "Health",
        "tags": [
          "General"
        ]
      }
    },
    "/api/print-jobs/{print_job_id}/file": {
      "put": {
        "description": "Upload pair, call 2 of 2: the raw bytes of the file CreatePrintJobUpload attached to\nthe draft.",
        "operationId": "upload_print_job_file_api_print_jobs__print_job_id__file_put",
        "parameters": [
          {
            "in": "path",
            "name": "print_job_id",
            "required": true,
            "schema": {
              "format": "uuid",
              "title": "Print Job Id",
              "type": "string"
            }
          }
        ],
        "responses": {
          "204": {
            "description": "Successful Response"
          },
          "400": {
            "description": "The bytes do not match the file"
          },
          "401": {
            "description": "Not signed in as a known user"
          },
          "403": {
            "description": "The account is not active"
          },
          "404": {
            "description": "No such print job, it is another user's, or no such file"
          },
          "409": {
            "description": "The print job is not a draft, or it has no file"
          },
          "422": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HTTPValidationError"
                }
              }
            },
            "description": "Validation Error"
          },
          "503": {
            "description": "File storage is unavailable"
          }
        },
        "summary": "Upload Print Job File",
        "tags": [
          "Files"
        ]
      }
    },
    "/api/server.v1.AgreementService/AcceptAgreement": {
      "post": {
        "description": "Records that a user accepted the current version of a document.",
        "operationId": "server.v1.AgreementService.AcceptAgreement",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.AcceptAgreementRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.AcceptAgreementResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "AcceptAgreement",
        "tags": [
          "server.v1.AgreementService"
        ]
      }
    },
    "/api/server.v1.AgreementService/GetAgreement": {
      "post": {
        "description": "Gets one agreement.",
        "operationId": "server.v1.AgreementService.GetAgreement",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetAgreementRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetAgreementResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetAgreement",
        "tags": [
          "server.v1.AgreementService"
        ]
      }
    },
    "/api/server.v1.AgreementService/ListLegalDocuments": {
      "post": {
        "description": "The current version of every legal document.",
        "operationId": "server.v1.AgreementService.ListLegalDocuments",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListLegalDocumentsRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListLegalDocumentsResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListLegalDocuments",
        "tags": [
          "server.v1.AgreementService"
        ]
      }
    },
    "/api/server.v1.AgreementService/ListOutstandingLegalDocuments": {
      "post": {
        "description": "The current documents a user has not accepted yet.",
        "operationId": "server.v1.AgreementService.ListOutstandingLegalDocuments",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListOutstandingLegalDocumentsRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListOutstandingLegalDocumentsResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListOutstandingLegalDocuments",
        "tags": [
          "server.v1.AgreementService"
        ]
      }
    },
    "/api/server.v1.BrandService/DeleteBrand": {
      "post": {
        "description": "Removes the brand, so the apps draw the default themes. Admins only.",
        "operationId": "server.v1.BrandService.DeleteBrand",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.DeleteBrandRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.DeleteBrandResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "DeleteBrand",
        "tags": [
          "server.v1.BrandService"
        ]
      }
    },
    "/api/server.v1.BrandService/GetBrand": {
      "post": {
        "description": "The brand, if one has been set.",
        "operationId": "server.v1.BrandService.GetBrand",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetBrandRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetBrandResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetBrand",
        "tags": [
          "server.v1.BrandService"
        ]
      }
    },
    "/api/server.v1.BrandService/UpdateBrand": {
      "post": {
        "description": "Sets the whole brand. Admins only.",
        "operationId": "server.v1.BrandService.UpdateBrand",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.UpdateBrandRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.UpdateBrandResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "UpdateBrand",
        "tags": [
          "server.v1.BrandService"
        ]
      }
    },
    "/api/server.v1.FileService/GetFile": {
      "post": {
        "description": "Gets one file.",
        "operationId": "server.v1.FileService.GetFile",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetFileRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetFileResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetFile",
        "tags": [
          "server.v1.FileService"
        ]
      }
    },
    "/api/server.v1.FileService/ListFiles": {
      "post": {
        "description": "Gets several files by ID.",
        "operationId": "server.v1.FileService.ListFiles",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListFilesRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListFilesResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListFiles",
        "tags": [
          "server.v1.FileService"
        ]
      }
    },
    "/api/server.v1.HealthCheckService/HealthCheck": {
      "post": {
        "description": "Reports the server's health.",
        "operationId": "server.v1.HealthCheckService.HealthCheck",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.HealthCheckRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.HealthCheckResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "HealthCheck",
        "tags": [
          "server.v1.HealthCheckService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/CreatePrintJob": {
      "post": {
        "description": "Step 1. Creates a DRAFT job to attach a file to.",
        "operationId": "server.v1.PrintJobService.CreatePrintJob",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.CreatePrintJobRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.CreatePrintJobResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "CreatePrintJob",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/CreatePrintJobUpload": {
      "post": {
        "description": "Step 2, and upload pair call 1 of 2. Creates the job's file record, links it to the job,\n and returns where to PUT the bytes (call 2 of 2). Calling it again replaces the file.",
        "operationId": "server.v1.PrintJobService.CreatePrintJobUpload",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.CreatePrintJobUploadRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.CreatePrintJobUploadResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "CreatePrintJobUpload",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/DeletePrintJobFile": {
      "post": {
        "description": "Deletes a DRAFT job's file, leaving the job with no file. Refused once the job is past DRAFT.",
        "operationId": "server.v1.PrintJobService.DeletePrintJobFile",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.DeletePrintJobFileRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.DeletePrintJobFileResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "DeletePrintJobFile",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/GetPrintJob": {
      "post": {
        "description": "Gets one print job with its file.",
        "operationId": "server.v1.PrintJobService.GetPrintJob",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetPrintJobRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetPrintJobResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetPrintJob",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/ListPrintJobs": {
      "post": {
        "description": "Lists print jobs with their files, one page at a time.",
        "operationId": "server.v1.PrintJobService.ListPrintJobs",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListPrintJobsRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListPrintJobsResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListPrintJobs",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/SubmitPrintJob": {
      "post": {
        "description": "Step 3. Submits a DRAFT job whose file has finished uploading, moving it to SUBMITTED. The\n server places it in a queue.",
        "operationId": "server.v1.PrintJobService.SubmitPrintJob",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.SubmitPrintJobRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.SubmitPrintJobResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "SubmitPrintJob",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrintJobService/TransitionPrintJob": {
      "post": {
        "description": "Staff move a job to its next status. Each action carries exactly the fields it needs; the\n server rejects an action that is not valid from the job's current status.",
        "operationId": "server.v1.PrintJobService.TransitionPrintJob",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.TransitionPrintJobRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.TransitionPrintJobResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "TransitionPrintJob",
        "tags": [
          "server.v1.PrintJobService"
        ]
      }
    },
    "/api/server.v1.PrinterQueueService/GetPrinterQueue": {
      "post": {
        "description": "Gets one queue.",
        "operationId": "server.v1.PrinterQueueService.GetPrinterQueue",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetPrinterQueueRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetPrinterQueueResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetPrinterQueue",
        "tags": [
          "server.v1.PrinterQueueService"
        ]
      }
    },
    "/api/server.v1.PrinterQueueService/ListPrinterQueues": {
      "post": {
        "description": "Lists queues, one page at a time.",
        "operationId": "server.v1.PrinterQueueService.ListPrinterQueues",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListPrinterQueuesRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListPrinterQueuesResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListPrinterQueues",
        "tags": [
          "server.v1.PrinterQueueService"
        ]
      }
    },
    "/api/server.v1.PrinterService/GetPrinter": {
      "post": {
        "description": "Gets one printer.",
        "operationId": "server.v1.PrinterService.GetPrinter",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetPrinterRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetPrinterResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetPrinter",
        "tags": [
          "server.v1.PrinterService"
        ]
      }
    },
    "/api/server.v1.PrinterService/ListPrinterTypes": {
      "post": {
        "description": "Lists the kinds of printer in the fleet, for choosing what to slice for. Open to students,\n because it names no printer and shows no status.",
        "operationId": "server.v1.PrinterService.ListPrinterTypes",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListPrinterTypesRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListPrinterTypesResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListPrinterTypes",
        "tags": [
          "server.v1.PrinterService"
        ]
      }
    },
    "/api/server.v1.PrinterService/ListPrinters": {
      "post": {
        "description": "Lists printers, one page at a time.",
        "operationId": "server.v1.PrinterService.ListPrinters",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListPrintersRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListPrintersResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListPrinters",
        "tags": [
          "server.v1.PrinterService"
        ]
      }
    },
    "/api/server.v1.PrinterService/TransitionPrinter": {
      "post": {
        "description": "An operator changes a printer's state. The server asks the printer server, and rejects an\n action that is not valid from the printer's current status.",
        "operationId": "server.v1.PrinterService.TransitionPrinter",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.TransitionPrinterRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.TransitionPrinterResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "TransitionPrinter",
        "tags": [
          "server.v1.PrinterService"
        ]
      }
    },
    "/api/server.v1.SlicerConfigurationService/GetSliceProfile": {
      "post": {
        "description": "Returns one slice profile.",
        "operationId": "server.v1.SlicerConfigurationService.GetSliceProfile",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetSliceProfileRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetSliceProfileResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetSliceProfile",
        "tags": [
          "server.v1.SlicerConfigurationService"
        ]
      }
    },
    "/api/server.v1.SlicerConfigurationService/GetSliceSettings": {
      "post": {
        "description": "Builds the engine settings for slicing on a printer type. Refuses a type that is not in the\n fleet, and an override the slice profile does not allow.",
        "operationId": "server.v1.SlicerConfigurationService.GetSliceSettings",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetSliceSettingsRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetSliceSettingsResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetSliceSettings",
        "tags": [
          "server.v1.SlicerConfigurationService"
        ]
      }
    },
    "/api/server.v1.UserService/CreateUser": {
      "post": {
        "description": "Creates a user.",
        "operationId": "server.v1.UserService.CreateUser",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.CreateUserRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.CreateUserResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "CreateUser",
        "tags": [
          "server.v1.UserService"
        ]
      }
    },
    "/api/server.v1.UserService/GetUser": {
      "post": {
        "description": "Gets a user by ID or by their identity provider reference.",
        "operationId": "server.v1.UserService.GetUser",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.GetUserRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.GetUserResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "GetUser",
        "tags": [
          "server.v1.UserService"
        ]
      }
    },
    "/api/server.v1.UserService/ListUsers": {
      "post": {
        "description": "Lists users, one page at a time.",
        "operationId": "server.v1.UserService.ListUsers",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.ListUsersRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.ListUsersResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "ListUsers",
        "tags": [
          "server.v1.UserService"
        ]
      }
    },
    "/api/server.v1.UserService/TransitionUserRole": {
      "post": {
        "description": "Changes what a user may do. Each action carries exactly the fields its role needs.",
        "operationId": "server.v1.UserService.TransitionUserRole",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.TransitionUserRoleRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.TransitionUserRoleResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "TransitionUserRole",
        "tags": [
          "server.v1.UserService"
        ]
      }
    },
    "/api/server.v1.UserService/TransitionUserStatus": {
      "post": {
        "description": "Suspends, reactivates or deletes a user.",
        "operationId": "server.v1.UserService.TransitionUserStatus",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.TransitionUserStatusRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.TransitionUserStatusResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "TransitionUserStatus",
        "tags": [
          "server.v1.UserService"
        ]
      }
    },
    "/api/server.v1.UserService/UpdateUser": {
      "post": {
        "description": "Changes the details a user manages themselves.",
        "operationId": "server.v1.UserService.UpdateUser",
        "parameters": [
          {
            "description": "Define the version of the Connect protocol",
            "example": 1,
            "in": "header",
            "name": "Connect-Protocol-Version",
            "schema": {
              "$ref": "#/components/schemas/connect-protocol-version"
            }
          },
          {
            "description": "Define the timeout, in ms",
            "example": 1000,
            "in": "header",
            "name": "Connect-Timeout-Ms",
            "schema": {
              "$ref": "#/components/schemas/connect-timeout-header"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/server.v1.UpdateUserRequest"
              }
            }
          },
          "required": true
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/server.v1.UpdateUserResponse"
                }
              }
            },
            "description": "Success"
          },
          "default": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/connect.error"
                }
              }
            },
            "description": "Error"
          }
        },
        "summary": "UpdateUser",
        "tags": [
          "server.v1.UserService"
        ]
      }
    }
  },
  "tags": [
    {
      "description": "Users' acceptance of the legal documents, served by the remote server.\n\n TEMP: each request names its user until the server maps a caller's access token to a user.\n Then the user is the authenticated caller and the user_id fields are removed.",
      "name": "server.v1.AgreementService"
    },
    {
      "description": "The installation's brand, served by the remote server. The apps load it as\n GET /api/brand.css and GET /api/brand/logo/{theme}, which need no sign-in. Only admins\n change it, even where the server does not enforce access otherwise.",
      "name": "server.v1.BrandService"
    },
    {
      "description": "File records, served by the remote server. The bytes are never sent through this service.",
      "name": "server.v1.FileService"
    },
    {
      "description": "Reports server health, for monitoring and deployment checks.",
      "name": "server.v1.HealthCheckService"
    },
    {
      "description": "Print job intake and review, served by the remote server. A job is created first, as a\n DRAFT; its file is then uploaded and attached to it, and the job is submitted.",
      "name": "server.v1.PrintJobService"
    },
    {
      "description": "The queues print jobs wait in, served by the remote server.",
      "name": "server.v1.PrinterQueueService"
    },
    {
      "description": "The printers the remote server knows of, with their latest reported state.",
      "name": "server.v1.PrinterService"
    },
    {
      "description": "How the slicer is configured for a print, decided by the server so its slice profiles are enforced\n in one place.",
      "name": "server.v1.SlicerConfigurationService"
    },
    {
      "description": "Manages the users who can sign in to the system.",
      "name": "server.v1.UserService"
    }
  ]
};
