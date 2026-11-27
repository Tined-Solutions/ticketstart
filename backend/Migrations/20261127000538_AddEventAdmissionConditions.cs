using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TicketeraOnline.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddEventAdmissionConditions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IdRequired",
                table: "Events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "MinimumAge",
                table: "Events",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "MinorsAllowed",
                table: "Events",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<bool>(
                name: "MinorsMustBeAccompanied",
                table: "Events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "OtherAdmissionConditions",
                table: "Events",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IdRequired",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "MinimumAge",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "MinorsAllowed",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "MinorsMustBeAccompanied",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "OtherAdmissionConditions",
                table: "Events");
        }
    }
}
