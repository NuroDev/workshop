use std::cell::RefCell;
use std::io::Cursor;

use image::{ImageBuffer, ImageFormat, Rgba};

thread_local! {
    /// Result buffer for returning variable-length data to the JS host.
    static RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Convert HSL to RGB.
/// - `hue`: 0.0–360.0
/// - `saturation`: 0.0–1.0
/// - `lightness`: 0.0–1.0
fn hsl_to_rgb(hue: f32, saturation: f32, lightness: f32) -> (u8, u8, u8) {
    let c = (1.0 - (2.0 * lightness - 1.0).abs()) * saturation;
    let h = hue / 60.0;
    let x = c * (1.0 - (h % 2.0 - 1.0).abs());
    let m = lightness - c / 2.0;

    let (r, g, b) = match h as u32 {
        0 => (c, x, 0.0),
        1 => (x, c, 0.0),
        2 => (0.0, c, x),
        3 => (0.0, x, c),
        4 => (x, 0.0, c),
        _ => (c, 0.0, x),
    };

    (
        ((r + m) * 255.0) as u8,
        ((g + m) * 255.0) as u8,
        ((b + m) * 255.0) as u8,
    )
}

/// Generate a 1280x720 PNG image filled with the given hue (0.0–360.0).
/// Full saturation, 50% lightness. Returns the byte length of the PNG.
#[no_mangle]
pub extern "C" fn generate_frame(hue: f32) -> u32 {
    let (r, g, b) = hsl_to_rgb(hue, 1.0, 0.5);
    let img = ImageBuffer::from_pixel(1280, 720, Rgba([r, g, b, 255]));

    let mut buf = Vec::new();
    img.write_to(&mut Cursor::new(&mut buf), ImageFormat::Png)
        .expect("PNG encoding failed");

    let len = buf.len() as u32;

    RESULT.with(|cell| {
        *cell.borrow_mut() = buf;
    });

    len
}

/// Returns a pointer to the result buffer for reading from JS.
#[no_mangle]
pub extern "C" fn get_result_ptr() -> *const u8 {
    RESULT.with(|cell| cell.borrow().as_ptr())
}
