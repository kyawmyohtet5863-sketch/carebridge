<?php

namespace Tests\Feature\Api\V1;

use App\Enums\Capability;
use App\Models\AccessGrant;
use App\Models\AuditLog;
use App\Models\Branding;
use App\Models\BrandingLogo;
use App\Models\User;
use App\Services\BrandPalette;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * School branding (planning report v1.1, section 6): edit draft, preview,
 * validate, publish; recover an earlier version or the default.
 */
class BrandingTest extends TestCase
{
    use RefreshDatabase;

    private User $mainAdmin;

    private User $office;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
        $this->mainAdmin = User::where('email', 'admin@carebridge.test')->first();
        $this->office = User::where('email', 'office.7a@carebridge.test')->first();
    }

    // --- Workflow --------------------------------------------------------------

    public function test_until_something_is_published_everyone_gets_the_carebridge_default(): void
    {
        $tokens = json_decode(file_get_contents(base_path('../design/tokens.json')), true)['color'];
        $scale = fn (string $role) => array_filter($tokens[$role], fn ($key) => $key !== '$description', ARRAY_FILTER_USE_KEY);

        $branding = $this->getJson('/api/v1/school')->assertOk()->json('data.branding');
        $this->assertSame(0, $branding['version']);
        $this->assertSame('CareBridge', $branding['name']);
        $this->assertNull($branding['logo']);
        // The server's copy of the default colours is the design tokens' own.
        $this->assertSame($scale('primary'), $branding['colors']['primary']);
        $this->assertSame($scale('accent'), $branding['colors']['accent']);
    }

    public function test_a_draft_is_private_until_it_is_published(): void
    {
        $this->save(1, ['name' => 'Demo Hill School', 'primary_color' => '#7A1F5C'])->assertOk()
            ->assertJsonPath('data.draft.revision', 2)
            ->assertJsonPath('data.draft.has_changes', true)
            ->assertJsonPath('data.draft.preview.name', 'Demo Hill School')
            ->assertJsonPath('data.draft.preview.colors.primary.700', '#7a1f5c');
        $logo = $this->upload(2, self::png())->assertOk()->assertJsonPath('data.draft.has_logo', true);
        $this->assertStringStartsWith('data:image/png;base64,', $logo->json('data.draft.preview.logo'));

        $path = '/api/v1/school/logo/'.BrandingLogo::value('hash');
        $this->getJson('/api/v1/school')->assertJsonPath('data.branding.version', 0)->assertJsonPath('data.branding.name', 'CareBridge');
        $this->get($path)->assertNotFound();

        $this->publish(3)->assertOk()
            ->assertJsonPath('data.published_version', 1)
            ->assertJsonPath('data.draft.has_changes', false)
            ->assertJsonPath('data.versions.0.published_by', $this->mainAdmin->name);
        $branding = $this->getJson('/api/v1/school')->json('data.branding');
        $this->assertSame([1, 'Demo Hill School'], [$branding['version'], $branding['name']]);
        $this->assertSame($path, '/api/v1'.$branding['logo']);
        $this->get($path)->assertOk()
            ->assertHeader('Content-Type', 'image/png')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            // Public, unlike answers about people (SecurityHeaders): the same for everyone, and never changes.
            ->assertHeader('Cache-Control', 'immutable, max-age=31536000, public');

        $this->assertSame(
            ['branding.draft_updated', 'branding.draft_updated', 'branding.published'],
            AuditLog::where('action', 'like', 'branding.%')->orderBy('id')->pluck('action')->all(),
        );
        // Publishing the same thing again would only add an empty version.
        $this->publish(3)->assertConflict();
    }

    public function test_earlier_versions_and_the_default_come_back_through_the_draft(): void
    {
        $this->save(1, ['name' => 'First Name']);
        $this->upload(2, self::png());
        $this->publish(3)->assertOk();
        $this->save(3, ['name' => 'Second Name']);
        $this->as()->deleteJson('/api/v1/branding/draft/logo', ['revision' => 4])->assertOk();
        $this->publish(5)->assertOk();

        $this->restore(5, 1)->assertOk()
            ->assertJsonPath('data.draft.name', 'First Name')
            ->assertJsonPath('data.draft.has_logo', true);
        $this->getJson('/api/v1/school')->assertJsonPath('data.branding.name', 'Second Name'); // not published yet
        $this->publish(6)->assertJsonPath('data.published_version', 3);

        $this->restore(6, 0)->assertJsonPath('data.draft.name', null)->assertJsonPath('data.draft.has_logo', false);
        $this->publish(7)->assertJsonPath('data.published_version', 4);
        $this->getJson('/api/v1/school')->assertJsonPath('data.branding.name', 'CareBridge')->assertJsonPath('data.branding.logo', null);

        $this->restore(7, 99)->assertUnprocessable()->assertJsonPath('error_codes.version', ['exists']);
        $this->assertSame(
            ['First Name', 'Second Name', 'First Name', null],
            Branding::whereNotNull('version')->orderBy('version')->pluck('name')->all(),
        );
    }

    public function test_nobody_overwrites_or_publishes_a_draft_they_have_not_seen(): void
    {
        $this->save(1, ['name' => 'Seen by nobody else'])->assertOk();

        $this->save(1, ['name' => 'Based on the old draft'])->assertConflict()->assertJsonPath('code', 'branding_changed');
        $this->upload(1, self::png())->assertConflict();
        $this->restore(1, 0)->assertConflict();
        $this->publish(1)->assertConflict()->assertJsonPath('code', 'branding_changed');
        $this->assertSame(0, Branding::whereNotNull('version')->count());
        $this->assertSame(0, BrandingLogo::count());
    }

    // --- Permissions -----------------------------------------------------------

    public function test_editing_and_publishing_are_separate_grants(): void
    {
        $this->as($this->office)->getJson('/api/v1/branding')->assertForbidden();

        $this->grant(Capability::BrandingEdit);
        $this->as($this->office)->getJson('/api/v1/branding')->assertOk();
        $this->save(1, ['name' => 'Office Draft'], $this->office)->assertOk();
        $this->publish(2, $this->office)->assertForbidden();

        AccessGrant::where('user_id', $this->office->id)->where('capability', 'branding.edit')->delete();
        $this->grant(Capability::BrandingPublish);
        $this->as($this->office)->getJson('/api/v1/branding')->assertOk();
        $this->save(2, ['name' => 'Changed'], $this->office)->assertForbidden();
        $this->upload(2, self::png(), $this->office)->assertForbidden();
        $this->restore(2, 0, $this->office)->assertForbidden();
        $this->publish(2, $this->office)->assertOk()->assertJsonPath('data.versions.0.name', 'Office Draft');

        foreach (['math.teacher@carebridge.test', 'guardian.one@carebridge.test'] as $email) {
            $user = User::where('email', $email)->first();
            $this->as($user)->getJson('/api/v1/branding')->assertForbidden();
            $this->publish(2, $user)->assertForbidden();
        }
    }

    public function test_branding_is_never_granted_for_one_section(): void
    {
        foreach (['branding.edit', 'branding.publish'] as $capability) {
            $this->as()->postJson("/api/v1/sub-admins/{$this->office->public_id}/grants", [
                'capability' => $capability,
                'section_id' => AccessGrant::where('user_id', $this->office->id)->value('section_id'),
                'reason' => 'Test',
            ])->assertUnprocessable();
        }
    }

    // --- Checks ----------------------------------------------------------------

    public function test_unreadable_colours_can_be_tried_but_not_published(): void
    {
        $this->save(1, ['primary_color' => '#ffd400'])->assertOk()
            ->assertJsonPath('data.draft.error_codes.primary_color', ['color_contrast']);
        $this->publish(2)->assertUnprocessable()->assertJsonPath('error_codes.primary_color', ['color_contrast']);

        foreach (['red', '#fff', '#0f766e;}', 'url(x)'] as $value) {
            $this->save(2, ['accent_color' => $value])->assertUnprocessable()->assertJsonPath('error_codes.accent_color', ['regex']);
        }
    }

    public function test_every_shade_used_for_text_is_readable_when_the_picked_colour_passes(): void
    {
        $dark = json_decode(file_get_contents(base_path('../design/tokens.json')), true)['dark'];
        $passed = 0;
        for ($r = 0; $r < 256; $r += 51) {
            for ($g = 0; $g < 256; $g += 51) {
                for ($b = 0; $b < 256; $b += 51) {
                    $color = sprintf('#%02x%02x%02x', $r, $g, $b);
                    if (BrandPalette::lowestContrast($color) < BrandPalette::MIN_CONTRAST) {
                        continue;
                    }
                    $passed++;
                    $scale = BrandPalette::for('primary', $color);
                    foreach (['700', '800', '900'] as $text) {
                        foreach (['#ffffff', '#f8fafc', $scale['50']] as $background) {
                            $this->assertGreaterThanOrEqual(4.5, BrandPalette::contrast($scale[$text], $background), "{$color} {$text}");
                        }
                    }
                    // Input borders and focus rings (WCAG 1.4.11).
                    $this->assertGreaterThanOrEqual(3, BrandPalette::contrast($scale['600'], '#ffffff'), $color);

                    // The same names in dark mode, where they show other shades.
                    $shown = fn (string $shade) => $scale[$dark['shades'][$shade]];
                    foreach (['700', '800', '900'] as $text) {
                        foreach ([$dark['white'], $dark['neutral']['50'], $shown('50')] as $background) {
                            $this->assertGreaterThanOrEqual(4.5, BrandPalette::contrast($shown($text), $background), "{$color} {$text} in dark mode");
                        }
                    }
                    $this->assertGreaterThanOrEqual(3, BrandPalette::contrast($shown('600'), $dark['white']), "{$color} in dark mode");
                }
            }
        }
        $this->assertGreaterThan(50, $passed);
    }

    public function test_picking_the_default_colour_keeps_the_default_scale(): void
    {
        $this->save(1, ['primary_color' => '#0F766E'])
            ->assertJsonPath('data.draft.primary_color', null)
            ->assertJsonPath('data.draft.has_changes', false);
    }

    public function test_a_myanmar_name_must_be_unicode(): void
    {
        // "School" typed correctly, then two names with Zawgyi letter order.
        $this->save(1, ['name' => 'ကျောင်း မြန်မာ ဒီမို'])->assertJsonPath('data.draft.error_codes', []);
        $this->save(2, ['name' => "\u{1031}\u{1000}\u{103A}\u{102C}\u{1004}\u{1039}\u{1038}"])
            ->assertJsonPath('data.draft.error_codes.name', ['myanmar_encoding']);
        $this->save(3, ['name' => "Demo \u{103B}\u{1019}\u{1014}\u{1039}\u{1019}\u{102C}"])
            ->assertJsonPath('data.draft.error_codes.name', ['myanmar_encoding']);
        $this->publish(4)->assertUnprocessable()->assertJsonPath('error_codes.name', ['myanmar_encoding']);

        $this->save(4, ['name' => "Demo \u{202E}loohcS"])->assertUnprocessable();
        $this->save(4, ['name' => str_repeat('a', 61)])->assertUnprocessable()->assertJsonPath('error_codes.name', ['max']);
    }

    public function test_a_logo_keeps_only_its_picture(): void
    {
        $secret = self::chunk('tEXt', "Author\0Private Person").self::chunk('eXIf', 'GPS position');
        $this->upload(1, self::png(extra: $secret).'<script>alert(1)</script>')->assertOk();
        $this->assertSame(self::png(), base64_decode(BrandingLogo::value('data')));

        // A logo that was replaced before anyone published it is not kept.
        $this->upload(2, self::png(100, 80))->assertOk();
        $this->assertSame(1, BrandingLogo::count());
    }

    /** @return array<string, array{0: string, 1: string}> */
    public static function badLogos(): array
    {
        $png = self::png();

        return [
            'svg' => ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'logo_format'],
            'html named .png' => ['<html></html>', 'logo_format'],
            'cut off' => [substr($png, 0, -20), 'logo_damaged'],
            'changed byte' => [substr_replace($png, 'X', 45, 1), 'logo_damaged'],
            'only a signature' => [substr($png, 0, 8), 'logo_damaged'],
            'no picture' => [substr($png, 0, 33).self::chunk('IEND', ''), 'logo_damaged'],
            'too small' => [self::png(32, 32), 'logo_dimensions'],
            'too large' => [self::png(1025, 1025), 'logo_dimensions'],
            'too wide' => [self::png(500, 100), 'logo_dimensions'],
            'too many bytes' => [$png.str_repeat('x', 200 * 1024), 'logo_too_large'],
            'unpacks to far more than its size' => [
                self::png(64, 64, pixels: gzcompress(str_repeat("\0", 20_000_000), 9)), 'logo_damaged',
            ],
        ];
    }

    #[DataProvider('badLogos')]
    public function test_other_files_are_refused(string $file, string $code): void
    {
        $this->upload(1, $file)->assertUnprocessable()->assertJsonPath('error_codes.logo', [$code]);
        $this->assertSame(0, BrandingLogo::count());
    }

    // --- Helpers ---------------------------------------------------------------

    private function as(?User $user = null): static
    {
        return $this->actingAs($user ?? $this->mainAdmin);
    }

    /** @param array<string, string|null> $choices */
    private function save(int $revision, array $choices, ?User $user = null): TestResponse
    {
        return $this->as($user)->putJson('/api/v1/branding/draft', [
            'revision' => $revision, 'name' => null, 'primary_color' => null, 'accent_color' => null, ...$choices,
        ]);
    }

    private function upload(int $revision, string $file, ?User $user = null): TestResponse
    {
        return $this->as($user)->post('/api/v1/branding/draft/logo', [
            'revision' => $revision, 'logo' => UploadedFile::fake()->createWithContent('logo.png', $file),
        ], ['Accept' => 'application/json']);
    }

    private function restore(int $revision, int $version, ?User $user = null): TestResponse
    {
        return $this->as($user)->postJson('/api/v1/branding/draft/restore', ['revision' => $revision, 'version' => $version]);
    }

    private function publish(int $revision, ?User $user = null): TestResponse
    {
        return $this->as($user)->postJson('/api/v1/branding/publish', ['revision' => $revision]);
    }

    private function grant(Capability $capability): void
    {
        AccessGrant::create([
            'user_id' => $this->office->id, 'capability' => $capability, 'section_id' => null,
            'reason' => 'Looks after school communications.', 'granted_by' => $this->mainAdmin->id,
        ]);
    }

    /** A plain greyscale PNG, made by hand: the tests do not need an image library. */
    public static function png(int $width = 64, int $height = 64, string $extra = '', ?string $pixels = null): string
    {
        return "\x89PNG\r\n\x1a\n"
            .self::chunk('IHDR', pack('NNC5', $width, $height, 8, 0, 0, 0, 0))
            .$extra
            .self::chunk('IDAT', $pixels ?? gzcompress(str_repeat("\0".str_repeat("\x80", $width), $height)))
            .self::chunk('IEND', '');
    }

    private static function chunk(string $type, string $data): string
    {
        return pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));
    }
}
