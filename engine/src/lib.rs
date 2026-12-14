//! Pixel kernels shared by camera, animated photographs and exported frames.
//! All image storage belongs to the caller. A single reusable scratch buffer
//! is used only during a synchronous call and has a hard 16 MiB ceiling.
use std::cell::RefCell;

const MAX_WORDS: usize = 4 * 1024 * 1024;
thread_local! {
    static WORK: RefCell<Vec<u32>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn reserve(words: usize) -> *mut u32 {
    if words == 0 || words > MAX_WORDS {
        return std::ptr::null_mut();
    }
    WORK.with(|work| {
        let mut buf = work.borrow_mut();
        if words > buf.len() {
            let extra = words - buf.len();
            if buf.try_reserve(extra).is_err() {
                return std::ptr::null_mut();
            }
            buf.resize(words, 0);
        }
        buf.as_mut_ptr()
    })
}

// Inverse bilinear map. Work in f64 after the f32 grid load, matching the
// browser's rounding on the half-pixel boundaries (including negative ties).
fn raster(buf: &mut [u32], w: usize, h: usize, cols: usize, rows: usize, step: usize) -> bool {
    if !(1..=1024).contains(&w)
        || !(1..=1024).contains(&h)
        || !(1..=256).contains(&cols)
        || !(1..=256).contains(&rows)
        || !(1..=32).contains(&step)
    {
        return false;
    }
    let stride = cols + 1;
    let verts = stride * (rows + 1);
    let pitch = cols * step;
    if buf.len() < w * h + 2 * verts + pitch * rows * step {
        return false;
    }
    let (src, rest) = buf.split_at_mut(w * h);
    let (xy, out) = rest.split_at_mut(2 * verts);
    let read = |i| f32::from_bits(xy[i]) as f64;
    let interval = step as f64;
    for j in 0..rows {
        for i in 0..cols {
            let a = j * stride + i;
            for dy in 0..step {
                let f = dy as f64 / interval;
                let lerp = |p: usize| read(p) + (read(p + stride) - read(p)) * f;
                let mut x = lerp(a);
                let mut y = lerp(a + verts);
                let dx = (lerp(a + 1) - x) / interval;
                let dv = (lerp(a + verts + 1) - y) / interval;
                let start = (j * step + dy) * pitch + i * step;
                for pixel in &mut out[start..start + step] {
                    let u = (x + 0.5).floor();
                    let v = (y + 0.5).floor();
                    *pixel = if u >= 0.0 && v >= 0.0 && u < w as f64 && v < h as f64 {
                        src[v as usize * w + u as usize]
                    } else {
                        0
                    };
                    x += dx;
                    y += dv;
                }
            }
        }
    }
    true
}

#[no_mangle]
pub extern "C" fn warp(w: usize, h: usize, cols: usize, rows: usize, step: usize) -> bool {
    WORK.with(|b| raster(&mut b.borrow_mut(), w, h, cols, rows, step))
}

// Expand the binary cutout to the full photograph without jagged edges.
fn expand(buf: &mut [u32], width: usize, height: usize, step: usize) -> bool {
    if !(1..=2048).contains(&width) || !(1..=2048).contains(&height) || !(1..=16).contains(&step) {
        return false;
    }
    let w = width.div_ceil(step);
    let h = height.div_ceil(step);
    if w < 2 || h < 2 || buf.len() < w * h + width * height {
        return false;
    }
    let (mask, out) = buf.split_at_mut(w * h);
    let sample = |i: usize| mask[i] as f64;
    let axis = |p: usize, n: usize| {
        let v = ((p as f64 + 0.5) / step as f64 - 0.5).clamp(0.0, n as f64 - 1.001);
        (v as usize, v - v.floor())
    };
    for y in 0..height {
        let (b, dv) = axis(y, h);
        for x in 0..width {
            let (a, du) = axis(x, w);
            let i = b * w + a;
            let row = |p| (1.0 - du) * sample(p) + du * sample(p + 1);
            out[y * width + x] =
                (255.0 * ((1.0 - dv) * row(i) + dv * row(i + w))).round_ties_even() as u32;
        }
    }
    true
}

#[no_mangle]
pub extern "C" fn alpha(width: usize, height: usize, step: usize) -> bool {
    WORK.with(|b| expand(&mut b.borrow_mut(), width, height, step))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identity_cell_and_outside() {
        let mut data = vec![11, 22, 33, 44];
        data.extend([0f32, 2., 0., 2., 0., 0., 2., 2.].map(f32::to_bits));
        data.resize(16, 0);
        assert!(raster(&mut data, 2, 2, 1, 1, 2));
        assert_eq!(&data[12..], [11, 22, 33, 44]);
        data[4] = (-1f32).to_bits();
        assert!(raster(&mut data, 2, 2, 1, 1, 2));
        assert_eq!(data[12], 0);
    }
    #[test]
    fn invalid_layouts_are_rejected() {
        assert!(!raster(&mut [0; 16], usize::MAX, 1, 1, 1, 1));
        assert!(!raster(&mut [0; 15], 2, 2, 1, 1, 2));
        assert!(!expand(&mut [0; 7], 2, 2, 1));
        assert!(!expand(&mut [0; 7], 0, 0, 0));
        assert!(reserve(MAX_WORDS + 1).is_null());
    }
    #[test]
    fn soft_boundary() {
        let mut data = [0; 20];
        data[1] = 1;
        data[3] = 1;
        assert!(expand(&mut data, 4, 4, 2));
        assert_eq!(&data[4..8], [0, 64, 191, 255]);
    }
}
